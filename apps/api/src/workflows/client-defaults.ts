import { createClientMutationWorkflow } from '../services/clients/clientMutations.ts';
import { createClientOperationGuard } from '../services/clients/clientMutationOperations.ts';
import { ensureClientMutationOperationsSchema } from '../db/clientMutationOperationsSchema.ts';
import crypto from 'node:crypto';
import { createClientActivityWriter } from '../services/clients/clientHistory.ts';
import { execute, queryOne, queryRows, withTransaction } from '../db/mysql.ts';
import { appNowSql, appTodayIso } from '../../../../shared/dates.ts';
import {
  boolField,
  normalizeDateInput,
  toNullableString,
  toNumber,
} from '../../../../shared/format.ts';
import { enviarMensagemModelo } from '../services/whatsapp/whatsapp.ts';
import { getPixConfig } from '../services/payments/pixConfig.ts';
import { debitarCreditos } from '../services/catalogs/creditos.ts';
import { verificarCreditosServidor } from '../services/clients/autoRenovacao.ts';
import {
  CreditosError,
  consumoRenovacao,
  lerPlanoAdicional,
} from '../../../../shared/clients/renewal.ts';
import {
  renovarPlanosDoCliente,
  validarPlanoAdicional,
} from '../services/clients/renovacaoConjunta.ts';
export function createDefaultClientMutationWorkflow() {
  return createClientMutationWorkflow({
    crypto,
    execute,
    queryOne,
    queryRows,
    withTransaction,
    appNowSql,
    appTodayIso,
    boolField,
    normalizeDateInput,
    toNullableString,
    toNumber,
    enviarMensagemModelo,
    runClientOperation: createClientOperationGuard({
      ensureSchema: ensureClientMutationOperationsSchema,
      execute,
      queryOne,
      sendMessage: enviarMensagemModelo,
    }),
    getPixConfig,
    CreditosError,
    consumoRenovacao,
    debitarCreditos,
    verificarCreditosServidor,
    lerPlanoAdicional,
    renovarPlanosDoCliente,
    validarPlanoAdicional,
    recordClientActivity: createClientActivityWriter(execute),
  });
}
