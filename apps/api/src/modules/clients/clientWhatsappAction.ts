// "Enviar WhatsApp" na lista de clientes: texto livre, modelo ou anexo.
import { prepareMessageAttachment } from '../whatsapp/messageAttachment.ts';
import type {
  ClientActionContext,
  ClientMutationDeps,
  ClientMutationHelpers,
} from './clientMutationContext.ts';

export function createWhatsappMessageAction(
  { queryRows, getPixConfig, recordClientActivity }: ClientMutationDeps,
  { sessaoWhatsappPrincipal }: ClientMutationHelpers,
) {
  return async function enviarWhatsapp({ userId, body, id, sendMessage, file, flash, redirect }: ClientActionContext) {
    const sessaoEscolhida = String(body.dispositivo ?? '').trim();
    const dispositivo = sessaoEscolhida
      ? (
          await queryRows(
            'SELECT sessao FROM whatsapp_devices WHERE sessao = :sessao AND user_id = :userId LIMIT 1',
            { sessao: sessaoEscolhida, userId },
          )
        )[0]
      : null;
    if (sessaoEscolhida && !dispositivo) {
      flash('modal-error', 'Dispositivo indisponível para esta conta.');
      return redirect('/clientes');
    }
    const sessao =
      dispositivo?.sessao || (await sessaoWhatsappPrincipal(userId));
    if (!sessao) {
      flash(
        'modal-error',
        'Cadastre um dispositivo em WhatsApp antes de enviar mensagens.',
      );
      return redirect('/clientes');
    }
    const templateId = Number(body.mensagem_id);
    const mediaTipo = String(body.media_tipo ?? '')
      .trim()
      .toLowerCase();
    const attachment = file
      ? prepareMessageAttachment(file, mediaTipo)
      : null;
    if (attachment && 'error' in attachment) {
      flash('modal-error', attachment.error);
      return redirect('/clientes');
    }
    if (mediaTipo && !attachment) {
      flash('modal-error', 'Selecione o arquivo do anexo.');
      return redirect('/clientes');
    }
    let texto = String(body.mensagem_texto ?? '').trim();
    const cliente = (
      await queryRows(
        'SELECT * FROM clientes WHERE id = :id AND user_id = :userId LIMIT 1',
        { id, userId },
      )
    )[0];
    if (!cliente) {
      flash('modal-error', 'Cliente não encontrado.');
      return redirect('/clientes');
    }
    // Sem texto digitado, mas com template escolhido: usa o texto do template.
    if (!texto && templateId) {
      const tpl = (
        await queryRows(
          'SELECT mensagem FROM mensagens WHERE id = :mensagemId AND user_id = :userId LIMIT 1',
          { mensagemId: templateId, userId },
        )
      )[0];
      texto = String(tpl?.mensagem ?? '').trim();
    }
    if (!texto && !attachment) {
      flash('modal-error', 'Digite uma mensagem ou anexe uma mídia.');
      return redirect('/clientes');
    }
    const result = await sendMessage(
      sessao,
      cliente,
      {
        mensagem: texto,
        mediaTipo: attachment?.type || null,
        mediaPath: attachment?.dataUrl || null,
      },
      undefined,
      await getPixConfig(userId),
    );
    if (result.ok) {
      await recordClientActivity({
        userId,
        clientId: id,
        type: 'mensagem',
        title: result.delivered ? 'Mensagem entregue' : 'Mensagem enviada',
        detail: result.delivered
          ? 'Entrega confirmada pelo WhatsApp.'
          : 'Aceita pelo WhatsApp; entrega ao cliente ainda não confirmada.',
        whatsappSession: result.session,
        whatsappMessageId: result.messageId,
      }).catch(() => {
        flash(
          'error',
          'A mensagem foi enviada, mas não foi possível registrar o histórico.',
        );
      });
      flash(
        'modal-success',
        result.delivered
          ? `Mensagem entregue para ${cliente.nome}.`
          : `Mensagem enviada para ${cliente.nome}. Ela costuma chegar ao celular em poucos segundos.`,
      );
    } else if (result.pending) {
      flash(
        'modal-error',
        'O WhatsApp ainda não confirmou o envio. Confira a conversa antes de reenviar; a mensagem pode chegar depois.',
      );
    } else {
      flash(
        'modal-error',
        `Não foi possível enviar para ${cliente.nome}: ${result.error || 'erro desconhecido'}`,
      );
    }
    return redirect('/clientes');
  };
}
