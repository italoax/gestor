import { createPaymentConfirmationWorkflow } from './paymentConfirmation.ts';
import { queryOne } from '../../core/db/mysql.ts';
import { renovarClienteAutomatico } from '../clients/autoRenovacao.ts';
import { renovarPlanosDoCliente } from '../clients/renovacaoConjunta.ts';
import { CreditosError } from '../../../../../shared/clients/renewal.ts';
import { sincronizarAlertasCreditos } from '../notifications/notificacoes.ts';
export function createDefaultPaymentConfirmation() {
  return createPaymentConfirmationWorkflow({
    queryOne,
    renovarClienteAutomatico,
    renovarPlanosDoCliente,
    CreditosError,
    sincronizarAlertasCreditos,
  });
}
