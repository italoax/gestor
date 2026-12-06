import { createClientMutationWorkflow } from './clientMutations.ts';
import { createClientOperationGuard } from './clientMutationOperations.ts';
import { ensureClientMutationOperationsSchema } from './clientMutationOperationsSchema.ts';
import crypto from 'node:crypto';
import { createClientActivityWriter } from './clientHistory.ts';
import { execute, queryOne, queryRows, withTransaction } from '../../core/db/mysql.ts';
import { appNowSql, appTodayIso } from '../../../../../shared/dates.ts';
import {
  boolField,
  normalizeDateInput,
  toNullableString,
  toNumber,
} from '../../../../../shared/format.ts';
import { enviarMensagemModelo } from '../whatsapp/whatsapp.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { debitarCreditos } from '../catalogs/creditos.ts';
import { verificarCreditosServidor } from './autoRenovacao.ts';
import {
  CreditosError,
  consumoRenovacao,
  lerPlanoAdicional,
} from '../../../../../shared/clients/renewal.ts';
import {
  renovarPlanosDoCliente,
  validarPlanoAdicional,
} from './renovacaoConjunta.ts';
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
