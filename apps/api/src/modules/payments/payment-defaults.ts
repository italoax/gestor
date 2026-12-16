import { createPaymentWorkflow } from './paymentWorkflow.ts';
import { claimPaymentCheck } from './paymentChecks.ts';
import { execute, queryOne, queryRows, withTransaction } from '../../core/db/mysql.ts';
import { env } from '../../core/config/env.ts';
import {
  configDoProvider,
  escolherProvedor,
  getProvider,
  normalizeStatus,
} from './paymentProvider.ts';
import { formatMoney, formatDateBr } from '../../../../../shared/format.ts';
import { registrarPagamentoPendente } from '../clients/renovacoesPendentes.ts';
import { enviarConfirmacaoPix } from './mensagemPix.ts';
import { createPaymentConfirmationDelivery } from './paymentConfirmationDelivery.ts';
import { ensurePaymentConfirmationsSchema } from './paymentConfirmationsSchema.ts';
import { tokenPagamentoOriginal } from './linkPagamentoUrl.ts';
import { escolhasRenovacao } from '../../../../../shared/clients/renewal.ts';
import { aplicarCupom } from '../growth/cupons.ts';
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
    aplicarCupom,
  });
}
export { urlPagamentoDoCliente } from '../clients/linkCliente.ts';
