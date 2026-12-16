import { env } from '../core/config/env.ts';
import { execute } from '../core/db/mysql.ts';
import { ensureCobrancasEnviosSchema } from '../modules/automation/cobrancasEnviosSchema.ts';
import {
  automationsEnabled,
  startEnabledAutomations,
} from '../core/security/automationPolicy.ts';
import { appTodayIso } from '../../../../shared/dates.ts';
import { createLogger } from '../core/lib/logger.ts';
import { createDefaultSchedulerHeartbeat } from '../modules/monitoring/schedulerHealthDefaults.ts';
import { defaultDeliveryTracker } from '../modules/monitoring/deliveryMonitoringDefaults.ts';
import { createAutomationHistoryRetention } from '../modules/automation/automationHistoryRetention.ts';
import { createDataRetention } from '../modules/monitoring/dataRetention.ts';
import {
  startCobrancasScheduler,
  stopCobrancasScheduler,
} from '../modules/automation/cobrancasScheduler.ts';
import {
  startStatusScheduler,
  stopStatusScheduler,
} from '../modules/status/statusScheduler.ts';
import { createDefaultPaymentWorkflow } from '../modules/payments/payment-defaults.ts';
import { createPaymentReconciliation } from '../modules/payments/paymentReconciliation.ts';
import { createReferralRewardJob } from '../modules/growth/referrals.ts';

// O backend e o worker dedicado usam os mesmos agendadores. No modo integrado,
// eles compartilham o processo e o pool MySQL já inicializado pelo backend.
export function createAutomationJobs() {
  const historyLogger = createLogger('historico-envios');
  const payments = createDefaultPaymentWorkflow();
  const paymentReconciliation = createPaymentReconciliation({
    reconcile: (afterId, signal) => payments.reconcilePending(afterId, signal),
    onError: (error) =>
      historyLogger.error('Erro na confirmação dos pagamentos.', error),
  });
  // Bônus de quem indicou um cliente que já pagou.
  const referralRewards = createReferralRewardJob({
    onError: (error) =>
      historyLogger.error('Erro no bônus de indicação.', error),
  });
  // Limpeza diária de registros temporários (alertas, notificações lidas…).
  const dataRetention = createDataRetention({
    onError: (error) => historyLogger.error('Erro na limpeza de registros antigos.', error),
    onCleanup: (nome, apagados) =>
      historyLogger.info(`Removidos ${nome}.`, { registros: apagados }),
  });
  const historyRetention = createAutomationHistoryRetention({
    enabled: () => automationsEnabled(env),
    today: appTodayIso,
    ensureSchema: ensureCobrancasEnviosSchema,
    execute,
    onError: (error) =>
      historyLogger.error('Erro na limpeza do histórico de envios.', error),
    onCleanup: (deleted, cutoff) =>
      historyLogger.info('Registros de envio com mais de 3 meses removidos.', {
        registros: deleted,
        anterioresA: cutoff,
      }),
  });
  return {
    start() {
      startEnabledAutomations(
        env,
        () =>
          startCobrancasScheduler(
            createDefaultSchedulerHeartbeat(),
            defaultDeliveryTracker,
          ),
        startStatusScheduler,
        () => historyRetention.start(),
        () => paymentReconciliation.start(),
        () => referralRewards.start(),
        () => dataRetention.start(),
      );
    },
    async stop() {
      await Promise.all([
        stopCobrancasScheduler(),
        stopStatusScheduler(),
        historyRetention.stop(),
        paymentReconciliation.stop(),
        referralRewards.stop(),
        dataRetention.stop(),
      ]);
    },
  };
}
