import { createPaymentWorkflow } from '../services/payments/paymentWorkflow.ts';
import { claimPaymentCheck } from '../db/paymentChecks.ts';
import { execute, queryOne, queryRows, withTransaction } from '../db/mysql.ts';
import { env } from '../config/env.ts';
import {
  configDoProvider,
  escolherProvedor,
  getProvider,
  normalizeStatus,
} from '../services/payments/paymentProvider.ts';
import { formatMoney, formatDateBr } from '../services/shared/format.ts';
import { registrarPagamentoPendente } from '../services/clients/renovacoesPendentes.ts';
import { enviarConfirmacaoPix } from '../services/payments/mensagemPix.ts';
import { createPaymentConfirmationDelivery } from '../services/payments/paymentConfirmationDelivery.ts';
import { ensurePaymentConfirmationsSchema } from '../db/paymentConfirmationsSchema.ts';
import { tokenPagamentoOriginal } from '../services/payments/linkPagamentoUrl.ts';
import { escolhasRenovacao } from '../services/clients/renovacaoOpcoes.ts';
export function createDefaultPaymentWorkflow() {
  const confirmPayment = createPaymentConfirmationDelivery({
    ensureSchema: ensurePaymentConfirmationsSchema,
    execute,
    queryRows,
    sendMessage: enviarConfirmacaoPix,
  });
  return createPaymentWorkflow({
    claimPaymentCheck,
    execute,
    queryOne,
    queryRows,
    withTransaction,
    env,
    configDoProvider,
    escolherProvedor,
    getProvider,
    normalizeStatus,
    formatMoney,
    formatDateBr,
    registrarPagamentoPendente,
    enviarConfirmacaoPix: confirmPayment,
    retryConfirmation: confirmPayment,
    reconcileConfirmations: confirmPayment.reconcile,
    tokenPagamentoOriginal,
    escolhasRenovacao,
  });
}
export { urlPagamentoDoCliente } from '../services/clients/linkCliente.ts';
