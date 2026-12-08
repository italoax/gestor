import { db } from '../../apps/api/src/core/db/mysql.ts';
import { env } from '../../apps/api/src/core/config/env.ts';
import { automationsEnabled } from '../../apps/api/src/core/security/automationPolicy.ts';
import { safeError } from '../../apps/api/src/core/security/safeError.ts';
import { executarCobrancasAutomaticasUmaVez } from '../../apps/api/src/modules/automation/cobrancasScheduler.ts';
import { executarAgendados } from '../../apps/api/src/modules/status/statusScheduler.ts';
import { ensureDeliveryMonitoringSchema } from '../../apps/api/src/modules/monitoring/deliveryMonitoringSchema.ts';
import { ensureWhatsappDeliverySchema } from '../../apps/api/src/modules/whatsapp/messageDeliveryStatus.ts';
import { defaultDeliveryTracker } from '../../apps/api/src/modules/monitoring/deliveryMonitoringDefaults.ts';
import { createDefaultSchedulerHeartbeat } from '../../apps/api/src/modules/monitoring/schedulerHealthDefaults.ts';
import { appNowSql } from '../../shared/dates.ts';
import {
  ensureErrorReportsSchema,
  recordErrorReport,
} from '../../apps/api/src/modules/monitoring/errorReports.ts';
import { flushErrorReports, setErrorSink } from '../../apps/api/src/core/lib/errorSink.ts';

const heartbeat = createDefaultSchedulerHeartbeat();

try {
  if (!automationsEnabled(env)) {
    console.log('[Cron automações] Execução desativada pela configuração.');
  } else {
    const startedAt = appNowSql();
    console.log(`[Cron automações] Início ${startedAt}.`);
    // A hospedagem encerra a API do WhatsApp quando ela fica ociosa. Este
    // acesso a cada rodada a mantém ativa e com a sessão conectada.
    if (env.whatsapp.sessionApiUrl)
      await fetch(`${env.whatsapp.sessionApiUrl}/health`, {
        signal: AbortSignal.timeout(30000),
      }).catch((error) =>
        console.warn('[Cron automações] API do WhatsApp sem resposta.', safeError(error)),
      );
    heartbeat.start();
    heartbeat.checking();
    await ensureDeliveryMonitoringSchema();
    await ensureWhatsappDeliverySchema();
    // Falhas desta rodada também aparecem em "Erros do sistema" no painel.
    await ensureErrorReportsSchema();
    setErrorSink(recordErrorReport);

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
  await flushErrorReports();
  await db.end().catch((error) => {
    console.error('[Cron automações] Falha ao fechar MySQL.', safeError(error));
    process.exitCode = 1;
  });
}
