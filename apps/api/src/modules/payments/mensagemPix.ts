import { queryOne } from '../../core/db/mysql.ts';
import { enviarMensagemModeloComRetry } from '../whatsapp/whatsapp.ts';
import { getPixConfig } from './pixConfig.ts';
export async function enviarConfirmacaoPix(userId, clienteId) {
  let attempted = false;
  try {
    const mensagem = await queryOne(
      `SELECT m.mensagem, m.media_tipo AS mediaTipo, m.media_path AS mediaPath
       FROM users u JOIN mensagens m ON m.id = u.mensagem_pix_confirmado_id AND m.user_id = u.id
      WHERE u.id = :userId`,
      { userId },
    );
    if (!mensagem) return false;
    const cliente = await queryOne(
      'SELECT * FROM clientes WHERE id = :clienteId AND user_id = :userId AND arquivado = 0',
      { clienteId, userId },
    );
    if (!cliente) return false;
    const dispositivo = await queryOne(
      'SELECT sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
      { userId },
    );
    if (!dispositivo?.sessao)
      throw new Error(
        'Nenhum dispositivo WhatsApp configurado para confirmar o PIX.',
      );
    const pix = await getPixConfig(userId);
    attempted = true;
    const resultado = await enviarMensagemModeloComRetry(
      dispositivo.sessao,
      cliente,
      {
        mensagem: mensagem.mensagem,
        mediaTipo: mensagem.mediaTipo,
        mediaPath: mensagem.mediaPath,
      },
      undefined,
      undefined,
      pix,
    );
    if (!resultado.ok)
      throw Object.assign(
        new Error(resultado.error || 'Falha no envio da confirmação do PIX.'),
        { retrySafe: resultado.retrySafe === true && !resultado.pending },
      );
    return true;
  } catch (error) {
    if (!attempted)
      throw Object.assign(
        new Error('Falha ao preparar a confirmação do PIX.'),
        {
          retrySafe: true,
          cause: error,
        },
      );
    throw error;
  }
}
