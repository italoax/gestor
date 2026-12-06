import { db } from '../../apps/api/src/db/mysql.ts';
import { env } from '../../apps/api/src/config/env.ts';
import { automationsEnabled } from '../../apps/api/src/security/automationPolicy.ts';
import { safeError } from '../../apps/api/src/security/safeError.ts';
import { executarCobrancasAutomaticasUmaVez } from '../../apps/api/src/services/automation/cobrancasScheduler.ts';
import { executarAgendados } from '../../apps/api/src/services/status/statusScheduler.ts';
import { ensureDeliveryMonitoringSchema } from '../../apps/api/src/db/deliveryMonitoringSchema.ts';
import { ensureWhatsappDeliverySchema } from '../../apps/api/src/services/whatsapp/messageDeliveryStatus.ts';
import { defaultDeliveryTracker } from '../../apps/api/src/services/monitoring/deliveryMonitoringDefaults.ts';
import { createDefaultSchedulerHeartbeat } from '../../apps/api/src/services/monitoring/schedulerHealthDefaults.ts';
import { appNowSql } from '../../shared/dates.ts';

const heartbeat = createDefaultSchedulerHeartbeat();

try {
  if (!automationsEnabled(env)) {
    console.log('[Cron automações] Execução desativada pela configuração.');
  } else {
    const startedAt = appNowSql();
    console.log(`[Cron automações] Início ${startedAt}.`);
    heartbeat.start();
    heartbeat.checking();
    await ensureDeliveryMonitoringSchema();
    await ensureWhatsappDeliverySchema();

    const [cobrancas, status] = await Promise.allSettled([
      executarCobrancasAutomaticasUmaVez(heartbeat, defaultDeliveryTracker),
      executarAgendados(),
    ]);
    const failures = [cobrancas, status]
      .filter((result) => result.status === 'rejected')
      .map((result) =>
        result.status === 'rejected' ? safeError(result.reason) : undefined,
      );

    if (failures.length) {
      heartbeat.failed();
      console.error(
        '[Cron automações] Uma ou mais tarefas falharam.',
        JSON.stringify(failures),
      );
      process.exitCode = 1;
    } else {
      heartbeat.idle();
      console.log(
        '[Cron automações] Concluído.',
        JSON.stringify({
          finishedAt: appNowSql(),
          cobrancas: cobrancas.status === 'fulfilled' ? cobrancas.value : null,
          status: status.status === 'fulfilled' ? status.value : null,
        }),
      );
    }
  }
} catch (error) {
  heartbeat.failed();
  console.error('[Cron automações] Falha fatal.', safeError(error));
  process.exitCode = 1;
} finally {
  await db.end().catch((error) => {
    console.error('[Cron automações] Falha ao fechar MySQL.', safeError(error));
    process.exitCode = 1;
  });
}
