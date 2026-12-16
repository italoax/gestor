// Sequência de recuperação: três mensagens para quem venceu e não renovou
// (7, 15 e 30 dias depois). Usa a regra "Vencidos" que a automação já tem e
// nasce pausada: nada é enviado até o responsável revisar e ativar.
import { execute as defaultExecute, queryOne as defaultQueryOne, queryRows as defaultQueryRows } from '../../core/db/mysql.ts';
import { descreverCupom } from './cupomRules.ts';

export const ETAPAS_RECUPERACAO = [7, 15, 30] as const;
export const tituloEtapa = (dias: number) => `Recuperação ${dias} dias`;

export type FormaPagamentoRecuperacao = 'pix' | 'link' | 'texto';

// Como o cliente paga nas mensagens, conforme o que está configurado.
export function formaDePagamento(pixConfigurado: boolean, linkConfigurado: boolean): FormaPagamentoRecuperacao {
  if (pixConfigurado) return 'pix';
  if (linkConfigurado) return 'link';
  return 'texto';
}

const fechamento = (forma: FormaPagamentoRecuperacao) =>
  forma === 'pix'
    ? 'É só pagar o Pix abaixo: o código já vem com o valor do seu plano.\n\n{cobranca_pix}'
    : forma === 'link'
      ? 'Renove pelo link abaixo, com Pix:\n🔗 {link_cliente}'
      : 'É só responder esta mensagem que eu te ajudo a renovar. 😉';

// Textos das três mensagens. Com cupom e link, a de 15 dias oferece o desconto.
export function mensagensRecuperacao(
  forma: FormaPagamentoRecuperacao,
  cupom: { codigo: string; tipo: string; valor: unknown } | null,
) {
  const oferta =
    cupom
      ? `Preparei uma condição especial para você voltar: use o cupom *${cupom.codigo}* (${descreverCupom(cupom)}) na página de pagamento.\n\n🔗 {link_cliente}`
      : `Ainda dá tempo de voltar com o mesmo plano (*{plano}*, {valor}). ${fechamento(forma)}`;
  return {
    7: `{saudacao} {primeiro_nome}! Sentimos sua falta por aqui. 😊\n\nSeu acesso venceu em *{vencimento}*. ${fechamento(forma)}`,
    15: `{saudacao} {primeiro_nome}! Tudo bem?\n\n${oferta}`,
    30: `{saudacao} {primeiro_nome}! Faz um mês que seu acesso venceu e queria saber se posso ajudar em algo.\n\nSe quiser voltar, ${forma === 'texto' ? 'é só responder esta mensagem.' : forma === 'pix' ? 'é só pagar o Pix abaixo.\n\n{cobranca_pix}' : 'renove pelo link:\n🔗 {link_cliente}'}\n\nSe preferir não receber mais mensagens, é só me avisar.`,
  } as Record<(typeof ETAPAS_RECUPERACAO)[number], string>;
}

export class RecuperacaoError extends Error {}

export function createRecoverySequence({
  queryOne = defaultQueryOne,
  queryRows = defaultQueryRows,
  execute = defaultExecute,
  pixConfigurado,
  linkConfigurado,
}: {
  queryOne?: typeof defaultQueryOne;
  queryRows?: typeof defaultQueryRows;
  execute?: typeof defaultExecute;
  pixConfigurado: (userId: number) => Promise<boolean>;
  linkConfigurado: (userId: number) => Promise<boolean>;
}) {
  // Cria as mensagens e regras que faltam; as que já existem ficam como estão.
  return async function criar(userId: number, cupomId: number | null) {
    let cupom = null;
    if (cupomId) {
      cupom = await queryOne(
        'SELECT codigo, tipo, valor FROM cupons WHERE id = :id AND user_id = :userId AND ativo = 1 LIMIT 1',
        { id: cupomId, userId },
      );
      if (!cupom) throw new RecuperacaoError('Escolha um cupom ativo ou deixe sem cupom.');
    }
    const link = await linkConfigurado(userId);
    // O cupom é digitado na página de pagamento, que só existe com banco integrado.
    if (cupom && !link)
      throw new RecuperacaoError(
        'O cupom é usado na página de pagamento, que precisa de um banco integrado em Integração de pagamento. Crie sem cupom ou configure o banco antes.',
      );
    const forma = formaDePagamento(await pixConfigurado(userId), link);
    const textos = mensagensRecuperacao(forma, cupom);
    const existentes = new Set(
      (
        await queryRows('SELECT titulo FROM cobrancas WHERE user_id = :userId', { userId })
      ).map((row) => String(row.titulo).trim().toLowerCase()),
    );
    let criadas = 0;
    for (const dias of ETAPAS_RECUPERACAO) {
      const titulo = tituloEtapa(dias);
      if (existentes.has(titulo.toLowerCase())) continue;
      const mensagem = await execute(
        'INSERT INTO mensagens (user_id, titulo, descricao, mensagem) VALUES (:userId, :titulo, :descricao, :mensagem)',
        {
          userId,
          titulo,
          descricao: `Para quem venceu há ${dias} dias e não renovou`,
          mensagem: textos[dias],
        },
      );
      await execute(
        `INSERT INTO cobrancas (user_id, titulo, descricao, tipo, gatilho, tipo_periodo, periodo, status, automatica,
            mensagem_id, hora_envio, dias_semana, rodape_antiban, ultima_execucao)
         VALUES (:userId, :titulo, :descricao, 'Vencidos', 'plano', 'Dias', :dias, 'Inativo', 0,
            :mensagemId, '10:00:00', '0,1,2,3,4,5,6', 1, '1970-01-01 00:00:00')`,
        {
          userId,
          titulo,
          descricao: `${dias} dia(s) após venc. do plano`,
          dias,
          mensagemId: mensagem.insertId,
        },
      );
      criadas++;
    }
    return { criadas, forma };
  };
}
