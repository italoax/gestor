import { queryRows, execute, queryOne, withTransaction } from '../core/db/mysql.ts';
import { recordSecurityEvent } from '../core/security/runtimeSecurity.ts';
import { appTodayIso } from '../../../../shared/dates.ts';
import { resumirAcessos } from '../modules/dashboard/dashboardAcessos.ts';
import {
  PAIS_NOME,
  UF_NOME,
  paisFromTelefone,
  ufFromTelefone,
} from '../modules/dashboard/geo.ts';
import bcrypt from 'bcryptjs';
import { invalidarPixConfig } from '../modules/payments/pixConfig.ts';
import {
  toNullableString,
  boolField,
  toNumber,
} from '../../../../shared/format.ts';
import {
  consultaDestinatariosCobranca,
  agruparAvisosCobranca,
} from '../modules/automation/cobrancaDestinatarios.ts';
import {
  dispararRegraManual,
  ensureCobrancasEnviosTable,
} from '../modules/automation/cobrancasScheduler.ts';
import {
  jaSemeou,
  marcarSemeado,
  seedMensagensPadrao,
} from '../modules/catalogs/catalogSeeds.ts';
import { env } from '../core/config/env.ts';
import {
  defaultDeliveryMonitoring,
  defaultDeliveryTracker,
} from '../modules/monitoring/deliveryMonitoringDefaults.ts';
import {
  automationsActiveInProduction,
  automationsEnabled,
} from '../core/security/automationPolicy.ts';
import { removerStatusExpirados } from '../modules/status/statusRetention.ts';
import { removerStatusWhatsapp } from '../modules/status/statusRemoval.ts';
import { statusHistoryData } from '../core/web/frontendPageData.ts';
import {
  carregarConfigsDoUsuario,
  salvarConfig,
  PROVIDER_LISTA,
  PROVIDER_NOMES,
  escolherProvedor,
} from '../modules/payments/paymentProvider.ts';
import {
  vapidPublicKey,
  pushDisponivel,
} from '../modules/push/push.ts';
import { publicHttpsUrl } from '../core/lib/publicNetwork.ts';
import {
  contarNaoLidas,
  excluirNotificacao,
  limparTodas,
  listarNotificacoes,
  marcarLida,
  marcarTodasLidas,
  sincronizarAlertasCreditos,
} from '../modules/notifications/notificacoes.ts';
import { caminhoPagamento } from '../modules/payments/linkPagamentoUrl.ts';
import {
  escolhasRenovacao,
  lerPlanoAdicional,
} from '../../../../shared/clients/renewal.ts';
import { createDashboardWorkflow } from '../modules/dashboard/dashboard.workflow.ts';
import { createAccountWorkflow } from '../modules/account/account.workflow.ts';
import { createTransactionsWorkflow } from '../modules/transactions/transactions.workflow.ts';
import { createMessagesWorkflow } from '../modules/messages/messages.workflow.ts';
import { createAutomationWorkflow } from '../modules/automation/automation.workflow.ts';
import { createAutomationPreview } from '../modules/automation/automationPreview.ts';
import { montarMensagem } from '../modules/whatsapp/whatsapp.ts';
import { getPixConfig } from '../modules/payments/pixConfig.ts';
import { createWhatsappWorkflow } from '../modules/whatsapp/whatsapp.workflow.ts';
import { ensureAutoReplySchema } from '../modules/whatsapp/autoReply.ts';
import { createStatusWorkflow } from '../modules/status/status.workflow.ts';
import { createPaymentSettingsWorkflow } from '../modules/payments/payment-settings.workflow.ts';
import { createPushWorkflow } from '../modules/push/push.workflow.ts';
import { createNotificationsWorkflow } from '../modules/notifications/notifications.workflow.ts';
import { createPortalWorkflow } from '../modules/portal/portal.workflow.ts';
import { createLandingWorkflow } from '../modules/landing/landing.workflow.ts';
import { createTermsAcceptanceRecorder } from '../modules/auth/termsAcceptances.ts';
import { ensureTermsAcceptancesSchema } from '../modules/auth/termsAcceptancesSchema.ts';
import { createPlaceholderWorkflow } from '../modules/placeholder/placeholder.workflow.ts';
export function createDefaultFeatures() {
  return {
    dashboard: createDashboardWorkflow({
      queryRows,
      appTodayIso,
      resumirAcessos,
      PAIS_NOME,
      UF_NOME,
      paisFromTelefone,
      ufFromTelefone,
    }),
    account: createAccountWorkflow({
      auditSecurity: recordSecurityEvent,
      bcrypt,
      execute,
      queryOne,
      queryRows,
      invalidarPixConfig,
      toNullableString,
    }),
    transactions: createTransactionsWorkflow({ execute, queryRows }),
    messages: createMessagesWorkflow({
      execute,
      queryRows,
      toNullableString,
    }),
    automation: createAutomationWorkflow({
      deliveryPreview: createAutomationPreview({
        queryRows,
        queryOne,
        appTodayIso,
        renderMessage: montarMensagem,
        getPixConfig,
        appUrl: env.appUrl,
        enabled: automationsEnabled(env),
      }),
      deliveryCenter: defaultDeliveryMonitoring,
      agendamentoAtivo: automationsActiveInProduction(env),
      withTransaction,
      execute,
      queryOne,
      queryRows,
      consultaDestinatariosCobranca,
      agruparAvisosCobranca,
      appTodayIso,
      boolField,
      toNullableString,
      toNumber,
      dispararRegraManual: (userId, ruleId) =>
        dispararRegraManual(userId, ruleId, defaultDeliveryTracker),
      ensureCobrancasEnviosTable,
      jaSemeou,
      marcarSemeado,
      seedMensagensPadrao,
    }),
    whatsapp: createWhatsappWorkflow({
      env,
      execute,
      queryOne,
      queryRows,
      appTodayIso,
      ensureCobrancasEnviosTable,
      ensureAutoReplySchema: () => ensureAutoReplySchema(),
    }),
    status: createStatusWorkflow({
      env,
      execute,
      queryRows,
      toNullableString,
      removerStatusExpirados,
      removerStatusWhatsapp,
      statusHistoryData,
    }),
    'payment-settings': createPaymentSettingsWorkflow({
      auditSecurity: recordSecurityEvent,
      execute,
      queryOne,
      queryRows,
      env,
      carregarConfigsDoUsuario,
      salvarConfig,
      PROVIDER_LISTA,
      PROVIDER_NOMES,
    }),
    push: createPushWorkflow({
      execute,
      vapidPublicKey,
      pushDisponivel,
      publicHttpsUrl,
    }),
    notifications: createNotificationsWorkflow({
      contarNaoLidas,
      excluirNotificacao,
      limparTodas,
      listarNotificacoes,
      marcarLida,
      marcarTodasLidas,
      sincronizarAlertasCreditos,
    }),
    portal: createPortalWorkflow({
      execute,
      queryOne,
      queryRows,
      escolherProvedor,
      caminhoPagamento,
      escolhasRenovacao,
      lerPlanoAdicional,
    }),
    landing: createLandingWorkflow({
      recordTermsAcceptance: createTermsAcceptanceRecorder({
        execute,
        queryOne,
        ensureSchema: ensureTermsAcceptancesSchema,
      }),
    }),
    placeholder: createPlaceholderWorkflow({}),
  };
}
