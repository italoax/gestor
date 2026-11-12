import { env } from '../../../src/config/env.ts';
import { execute } from '../../../src/db/mysql.ts';
import { ensureCobrancasEnviosSchema } from '../../../src/db/cobrancasEnviosSchema.ts';
import {
  automationsEnabled,
  startEnabledAutomations,
} from '../../../src/security/automationPolicy.ts';
import { appTodayIso } from '../../../src/services/shared/dates.ts';
import { createLogger } from '../../../src/services/shared/logger.ts';
import { createDefaultSchedulerHeartbeat } from '../../../src/services/monitoring/schedulerHealthDefaults.ts';
import { defaultDeliveryTracker } from '../../../src/services/monitoring/deliveryMonitoringDefaults.ts';
import { createAutomationHistoryRetention } from '../../../src/services/automation/automationHistoryRetention.ts';
import {
  startCobrancasScheduler,
  stopCobrancasScheduler,
} from '../../../src/services/automation/cobrancasScheduler.ts';
import {
  startStatusScheduler,
  stopStatusScheduler,
} from '../../../src/services/status/statusScheduler.ts';
import { createDefaultPaymentWorkflow } from '../../../src/workflows/payment-defaults.ts';
import { createPaymentReconciliation } from '../../../src/services/payments/paymentReconciliation.ts';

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
      );
    },
    async stop() {
      await Promise.all([
        stopCobrancasScheduler(),
        stopStatusScheduler(),
        historyRetention.stop(),
        paymentReconciliation.stop(),
      ]);
    },
  };
}
