import { queryRows, execute, queryOne, withTransaction } from '../db/mysql.ts';
import { recordSecurityEvent } from '../security/runtimeSecurity.ts';
import { appTodayIso } from '../services/shared/dates.ts';
import { resumirAcessos } from '../services/dashboard/dashboardAcessos.ts';
import {
  PAIS_NOME,
  UF_NOME,
  paisFromTelefone,
  ufFromTelefone,
} from '../services/dashboard/geo.ts';
import bcrypt from 'bcryptjs';
import { invalidarPixConfig } from '../services/payments/pixConfig.ts';
import {
  toNullableString,
  boolField,
  toNumber,
} from '../services/shared/format.ts';
import {
  consultaDestinatariosCobranca,
  agruparAvisosCobranca,
} from '../services/automation/cobrancaDestinatarios.ts';
import {
  dispararRegraManual,
  ensureCobrancasEnviosTable,
} from '../services/automation/cobrancasScheduler.ts';
import {
  jaSemeou,
  marcarSemeado,
  seedMensagensPadrao,
} from '../services/catalogs/catalogSeeds.ts';
import { env } from '../config/env.ts';
import {
  defaultDeliveryMonitoring,
  defaultDeliveryTracker,
} from '../services/monitoring/deliveryMonitoringDefaults.ts';
import { automationsEnabled } from '../security/automationPolicy.ts';
import { removerStatusExpirados } from '../services/status/statusRetention.ts';
import { removerStatusWhatsapp } from '../services/status/statusRemoval.ts';
import { statusHistoryData } from '../services/web/frontendPageData.ts';
import {
  carregarConfigsDoUsuario,
  salvarConfig,
  PROVIDER_LISTA,
  PROVIDER_NOMES,
  escolherProvedor,
} from '../services/payments/paymentProvider.ts';
import {
  vapidPublicKey,
  pushDisponivel,
} from '../services/notifications/push.ts';
import { publicHttpsUrl } from '../services/shared/publicNetwork.ts';
import {
  contarNaoLidas,
  excluirNotificacao,
  limparTodas,
  listarNotificacoes,
  marcarLida,
  marcarTodasLidas,
  sincronizarAlertasCreditos,
} from '../services/notifications/notificacoes.ts';
import { caminhoPagamento } from '../services/payments/linkPagamentoUrl.ts';
import {
  escolhasRenovacao,
  lerPlanoAdicional,
} from '../services/clients/renovacaoOpcoes.ts';
import { createDashboardWorkflow } from './dashboard.ts';
import { createAccountWorkflow } from './account.ts';
import { createTransactionsWorkflow } from './transactions.ts';
import { createMessagesWorkflow } from './messages.ts';
import { createAutomationWorkflow } from './automation.ts';
import { createAutomationPreview } from '../services/automation/automationPreview.ts';
import { montarMensagem } from '../services/whatsapp/whatsapp.ts';
import { getPixConfig } from '../services/payments/pixConfig.ts';
import { createWhatsappWorkflow } from './whatsapp.ts';
import { createStatusWorkflow } from './status.ts';
import { createPaymentSettingsWorkflow } from './payment-settings.ts';
import { createPushWorkflow } from './push.ts';
import { createNotificationsWorkflow } from './notifications.ts';
import { createPortalWorkflow } from './portal.ts';
import { createLandingWorkflow } from './landing.ts';
import { createTermsAcceptanceRecorder } from '../services/auth/termsAcceptances.ts';
import { ensureTermsAcceptancesSchema } from '../db/termsAcceptancesSchema.ts';
import { createPlaceholderWorkflow } from './placeholder.ts';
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
      agendamentoAtivo: automationsEnabled(env),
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
