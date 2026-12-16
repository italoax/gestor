import { safeError } from './core/security/safeError.ts';
import { ensureDeliveryMonitoringSchema } from './modules/monitoring/deliveryMonitoringSchema.ts';
import { ensureErrorReportsSchema, recordErrorReport } from './modules/monitoring/errorReports.ts';
import { ensureGrowthSchema } from './modules/growth/growthSchema.ts';
import { setErrorSink } from './core/lib/errorSink.ts';
import { ensureWhatsappDeliverySchema } from './modules/whatsapp/messageDeliveryStatus.ts';
import { stopWhenSupervisorExits } from './core/runtime/supervisorLifecycle.ts';
import express from 'express';
import { createWorker } from './bootstrap/create-worker.ts';
import { env } from './core/config/env.ts';
import { db } from './core/db/mysql.ts';
import {
  databaseStartupMessage,
  waitForDatabase,
} from './core/db/startup.ts';
import { createErrorHandler } from './core/middleware/errorHandler.ts';

import { createAutomationJobs } from './bootstrap/automation-jobs.ts';

const jobs = createAutomationJobs();

let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
try {
  const application = express();
  application.disable('x-powered-by');
  worker = await createWorker({
    application,
    handleError: createErrorHandler(env.nodeEnv),
    initialize: async () => {
      await waitForDatabase(
        () => db.query({ sql: 'SELECT 1', timeout: 5000 }),
        {
          onRetry: (attempt, code, delayMs) =>
            console.warn(
              `[Worker] MySQL indisponível (${code}); tentativa ${attempt}/3 em ${delayMs / 1000}s.`,
            ),
        },
      );
      if (!env.localMode) await ensureDeliveryMonitoringSchema();
      await ensureWhatsappDeliverySchema();
      // Erros do logger e das requisições passam a aparecer em /admin/erros.
      await ensureErrorReportsSchema();
      setErrorSink(recordErrorReport);
      await ensureGrowthSchema();
    },
    checkDatabase: () => db.query({ sql: 'SELECT 1', timeout: 5000 }),
    startAutomations: () => jobs.start(),
    stopAutomations: () => jobs.stop(),
    async closeSessionStores() {},
    closeDatabase: () => db.end(),
  });
  worker.enableShutdownHooks(['SIGINT', 'SIGTERM']);
  stopWhenSupervisorExits();
  if (process.env.WORKER_SOCKET) await worker.listen(process.env.WORKER_SOCKET);
  else await worker.listen(env.workerPort, '127.0.0.1');
  const address = worker.getHttpServer().address();
  if (typeof address === 'string')
    process.send?.({ type: 'listening', socketPath: address });
  if (address && typeof address === 'object')
    process.send?.({ type: 'listening', port: address.port });
  if (process.env.GESTOR_COMPACT_LOGS === 'true') {
    console.log(
      env.runAutomations && !env.localMode
        ? '[Automações] Prontas.'
        : '[Automações] Desativadas; nenhum timer iniciado.',
    );
  } else {
    console.log(
      typeof address === 'string'
        ? '[Worker] Automações prontas no canal interno.'
        : `[Worker] Automações prontas na porta ${address?.port ?? env.workerPort}.`,
    );
    console.log(
      env.runAutomations && !env.localMode
        ? '[Worker] Automações explicitamente habilitadas.'
        : '[Worker] Automações desativadas; nenhum timer iniciado.',
    );
  }
} catch (error) {
  const databaseLimit =
    (error as { code?: string })?.code === 'ER_USER_LIMIT_REACHED';
  if (databaseLimit && process.env.LOG_VERBOSE !== 'true')
    console.error(
      '[Worker] MySQL atingiu um limite de recursos. As automações não puderam iniciar; verifique a cota na hospedagem.',
    );
  else {
    const databaseMessage = databaseStartupMessage(error);
    if (databaseMessage) console.error(`[Worker] ${databaseMessage}`);
    else console.error('Erro ao iniciar o worker NestJS:', safeError(error));
  }
  if (worker) await worker.close();
  else await db.end();
  process.exit(databaseLimit ? 78 : 1);
}
