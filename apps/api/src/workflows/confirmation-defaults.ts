import { createPaymentConfirmationWorkflow } from '../services/payments/paymentConfirmation.ts';
import { queryOne } from '../db/mysql.ts';
import { renovarClienteAutomatico } from '../services/clients/autoRenovacao.ts';
import { renovarPlanosDoCliente } from '../services/clients/renovacaoConjunta.ts';
import { CreditosError } from '../../../../shared/clients/renewal.ts';
import { sincronizarAlertasCreditos } from '../services/notifications/notificacoes.ts';
export function createDefaultPaymentConfirmation() {
  return createPaymentConfirmationWorkflow({
    queryOne,
    renovarClienteAutomatico,
    renovarPlanosDoCliente,
    CreditosError,
    sincronizarAlertasCreditos,
  });
}
