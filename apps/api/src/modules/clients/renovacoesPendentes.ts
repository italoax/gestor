import { safeError } from '../../core/security/safeError.ts';
import { queryRows, withTransaction } from '../../core/db/mysql.ts';
import { formatMoney } from '../../../../../shared/format.ts';
import { opcoesRenovacao } from '../../../../../shared/clients/renewal.ts';
import { enviarPushParaUsuario } from '../push/push.ts';
import { ensurePaymentConfirmationsSchema } from '../payments/paymentConfirmationsSchema.ts';
import { queuePaymentConfirmation } from '../payments/paymentConfirmationDelivery.ts';
function duracaoPagamento(row) {
  const dados = row.dados ? JSON.parse(row.dados) : null;
  if (dados?.versao === 1 && Array.isArray(dados.itens)) {
    return dados.itens
      .map(
        (item) =>
          `${item.plano}: ${opcoesRenovacao(item, 0).find((opcao) => opcao.periodos === Number(row.periodos))?.label || `${row.periodos} período(s)`}`,
      )
      .join(' + ');
  }
  const plano = row.dados ? JSON.parse(row.dados) : null;
  return (
    opcoesRenovacao(plano, Number(row.valor)).find(
      (opcao) => opcao.periodos === Number(row.periodos),
    )?.label || `${Number(row.periodos) || 1} período(s) do plano`
  );
}
export function createPendingPaymentRegistrar({
  withTransaction,
  enviarPushParaUsuario,
  ensureConfirmations = async () => {},
  queueConfirmation = async (_connection, _paymentId, _userId, _clientId) => {},
}) {
  return async function registrarPagamentoPendente(pagamentoId, userId) {
    await ensureConfirmations();
    const aviso = await withTransaction(async (conn) => {
      const [rows] = await conn.query(
        `SELECT p.id, p.cliente_id AS clienteId, c.nome, c.plano, p.valor,
              p.renovacao_periodos AS periodos, p.renovacao_dados AS dados, p.pago_em AS pagoEm
         FROM pagamentos p JOIN clientes c ON c.id = p.cliente_id AND c.user_id = p.user_id
        WHERE p.id = :pagamentoId AND p.user_id = :userId AND p.status = 'approved'
          AND p.user_notificado = 0 AND p.renovado_em IS NULL FOR UPDATE`,
        { pagamentoId, userId },
      );
      const row = rows[0];
      if (!row) return null;
      const titulo = `${row.nome} pagou ${formatMoney(row.valor)}`.slice(
        0,
        190,
      );
      const mensagem = `Renovação por ${duracaoPagamento(row)} pendente no painel. Renove o acesso e depois marque como renovado.`;
      await conn.execute(
        `INSERT INTO notificacoes (user_id, titulo, mensagem, tipo, url, pagamento_id)
       VALUES (:userId, :titulo, :mensagem, 'renovacao_pendente', '/clientes#renovacoes-pendentes', :pagamentoId)`,
        { userId, titulo, mensagem, pagamentoId },
      );
      await conn.execute(
        'UPDATE pagamentos SET user_notificado = 1 WHERE id = :pagamentoId AND user_id = :userId',
        { pagamentoId, userId },
      );
      // A pendência do WhatsApp e o aviso do gestor são gravados juntos.
      await queueConfirmation(conn, pagamentoId, userId, row.clienteId);
      return { titulo, mensagem };
    });
    if (!aviso) return false;
    await enviarPushParaUsuario(userId, {
      title: aviso.titulo,
      body: aviso.mensagem,
      url: '/clientes#renovacoes-pendentes',
      tag: `pagamento-pendente-${pagamentoId}`,
    }).catch((error) =>
      console.warn('[pagamento] push falhou:', safeError(error)),
    );
    return true;
  };
}
export const registrarPagamentoPendente = createPendingPaymentRegistrar({
  withTransaction,
  enviarPushParaUsuario,
  ensureConfirmations: ensurePaymentConfirmationsSchema,
  queueConfirmation: queuePaymentConfirmation,
});
export async function listarRenovacoesPendentes(userId) {
  const rows = await queryRows(
    `SELECT p.id, p.cliente_id AS clienteId, c.nome, c.plano, p.valor,
            p.renovacao_periodos AS periodos, p.renovacao_dados AS dados, p.pago_em AS pagoEm
       FROM pagamentos p JOIN clientes c ON c.id = p.cliente_id AND c.user_id = p.user_id
       JOIN notificacoes n ON n.pagamento_id = p.id AND n.user_id = p.user_id
      WHERE p.user_id = :userId AND p.status = 'approved' AND p.renovado_em IS NULL
      ORDER BY p.pago_em ASC, p.id ASC`,
    { userId },
  );
  return rows.map((row) => ({ ...row, duracao: duracaoPagamento(row) }));
}
