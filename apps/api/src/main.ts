import { safeError } from '../../../src/security/safeError.ts';
import path from 'node:path';
import { createApkLibrary } from '../../../src/services/downloads/apkLibrary.ts';
import { runtimeStorage } from '../../../src/services/runtime/runtimeStorage.ts';
import { readDefaultSchedulerHealth } from '../../../src/services/monitoring/schedulerHealthDefaults.ts';
import { createDeliveryWatchdog } from '../../../src/services/monitoring/deliveryMonitoringDefaults.ts';
import { ensureDeliveryMonitoringSchema } from '../../../src/db/deliveryMonitoringSchema.ts';
import { ensureClientHistorySchema } from '../../../src/services/clients/clientHistory.ts';
import { stopWhenSupervisorExits } from '../../../src/services/runtime/supervisorLifecycle.ts';
import { createInlineAutomations } from '../../../src/services/automation/inlineAutomations.ts';
import { automationsEnabled } from '../../../src/security/automationPolicy.ts';
import { listarRenovacoesPendentes } from '../../../src/services/clients/renovacoesPendentes.ts';
import bcrypt from 'bcryptjs';
import { createLoginAttempts } from '../../../src/services/auth/loginAttempts.ts';
import { recordSecurityEvent } from '../../../src/security/runtimeSecurity.ts';
import { twoFactor } from '../../../src/security/twoFactorDefaults.ts';
import { createDefaultFeatures } from '../../../src/workflows/defaults.ts';
import { urlPagamentoDoCliente } from '../../../src/workflows/payment-defaults.ts';
import { createDefaultPaymentWorkflow } from '../../../src/workflows/payment-defaults.ts';
import { createDefaultPaymentConfirmation } from '../../../src/workflows/confirmation-defaults.ts';
import { createDefaultClientMutationWorkflow } from '../../../src/workflows/client-defaults.ts';
import { createBackend } from './create-backend.ts';
import { createApplication } from '../../../src/app.ts';
import { env } from '../../../src/config/env.ts';
import { db, queryRows, queryOne, execute } from '../../../src/db/mysql.ts';
import {
  databaseStartupMessage,
  waitForDatabase,
} from '../../../src/db/startup.ts';
import {
  jaSemeou,
  marcarSemeado,
} from '../../../src/services/catalogs/catalogSeeds.ts';
import { aplicativosConfig } from '../../../src/config/catalogs.ts';
import { dispositivosConfig } from '../../../src/config/catalogs.ts';
import { createErrorHandler } from '../../../src/middleware/errorHandler.ts';
import { closeSessionStores } from '../../../src/db/sessionStore.ts';
import {
  startBackupScheduler,
  stopBackupScheduler,
} from '../../../src/services/backup/backupScheduler.ts';
import { rodarBackupAgendado } from '../../../src/services/backup/backup.ts';
import { appTodayIso } from '../../../src/services/shared/dates.ts';
import { createLogger } from '../../../src/services/shared/logger.ts';
import { createTransactionHistoryRetention } from '../../../src/services/transactions/transactionHistoryRetention.ts';

const { app: application, stopDevReload } = createApplication();
const deliveryWatchdog = createDeliveryWatchdog();
const transactionsLogger = createLogger('historico-transacoes');
const transactionRetention = createTransactionHistoryRetention({
  enabled: () => !env.localMode,
  today: appTodayIso,
  execute,
  beforeCleanup: rodarBackupAgendado,
  onError: (error) =>
    transactionsLogger.error('Erro na limpeza das transações.', error),
  onCleanup: (deleted, cutoff) =>
    transactionsLogger.info('Transações com mais de 2 meses removidas.', {
      registros: deleted,
      anterioresA: cutoff,
    }),
});
const inlineAutomations = createInlineAutomations({
  enabled:
    process.env.GESTOR_INLINE_AUTOMATIONS === 'true' && automationsEnabled(env),
  load: async () =>
    (await import('./automation-jobs.ts')).createAutomationJobs(),
  onReady: () =>
    console.log(
      '[Automações] Prontas no processo do backend; nenhum worker adicional.',
    ),
  onError: (error) =>
    console.error(
      '[Automações] Falha ao iniciar no backend:',
      safeError(error),
    ),
});
let backend: Awaited<ReturnType<typeof createBackend>> | undefined;
try {
  backend = await createBackend({
    application,
    features: createDefaultFeatures(),
    apkLibrary: createApkLibrary({ execute, queryRows, queryOne,
      directory: () => path.join(runtimeStorage().uploads, '.apk-downloads') }),
    auth: {
      twoFactor,
      queryOne,
      comparePassword: bcrypt.compare,
      loginAttempts: createLoginAttempts({
        execute,
        queryOne,
        audit: recordSecurityEvent,
      }),
      auditSecurity: recordSecurityEvent,
    },
    payments: createDefaultPaymentWorkflow(),
    confirmPayment: createDefaultPaymentConfirmation(),
    catalogs: {
      configs: {
        aplicativos: aplicativosConfig,
        dispositivos: dispositivosConfig,
      },
      queryRows,
      queryOne,
      execute,
      jaSemeou,
      marcarSemeado,
    },
    plansServers: { queryRows, queryOne, execute, jaSemeou, marcarSemeado },
    clientMutations: createDefaultClientMutationWorkflow(),
    clients: {
      queryRows,
      queryOne,
      execute,
      listPendingRenewals: listarRenovacoesPendentes,
      paymentUrl: urlPagamentoDoCliente,
    },
    handleError: createErrorHandler(env.nodeEnv),
    async initialize() {
      await waitForDatabase(
        () => db.query({ sql: 'SELECT 1', timeout: 5000 }),
        {
          onRetry: (attempt, code, delayMs) =>
            console.warn(
              `[Backend] MySQL indisponível (${code}); tentativa ${attempt}/3 em ${delayMs / 1000}s.`,
            ),
        },
      );
      await twoFactor.initialize();
      if (!env.localMode) await ensureDeliveryMonitoringSchema();
      await ensureClientHistorySchema(execute);
      if (env.localMode && process.env.GESTOR_COMPACT_LOGS !== 'true') {
        console.log('Modo local: automações desativadas; sessões em memória.');
      }
    },
    checkDatabase: () => db.query({ sql: 'SELECT 1', timeout: 5000 }),
    schedulerStatus: readDefaultSchedulerHealth,
    startAutomations() {
      // O backup acompanha o backend, independentemente dos envios automáticos.
      startBackupScheduler();
      transactionRetention.start();
      if (!env.localMode) deliveryWatchdog.start();
      void inlineAutomations.start();
    },
    async stopAutomations() {
      await Promise.all([
        stopBackupScheduler(),
        transactionRetention.stop(),
        deliveryWatchdog.stop(),
        inlineAutomations.stop(),
      ]);
    },
    stopDevReload,
    closeSessionStores,
    closeDatabase: () => db.end(),
  });
  backend.enableShutdownHooks(['SIGINT', 'SIGTERM']);
  stopWhenSupervisorExits();
  if (process.env.BACKEND_SOCKET)
    await backend.listen(process.env.BACKEND_SOCKET);
  else
    await backend.listen(
      env.port,
      env.host ?? (env.localMode ? '127.0.0.1' : '0.0.0.0'),
    );
  const address = backend.getHttpServer().address();
  if (typeof address === 'string')
    process.send?.({ type: 'listening', socketPath: address });
  if (address && typeof address === 'object')
    process.send?.({ type: 'listening', port: address.port });
  console.log(
    process.env.GESTOR_COMPACT_LOGS === 'true'
      ? '[Backend] Pronto.'
      : `[Backend] Pronto em ${env.appUrl || `http://localhost:${env.port}`}`,
  );
} catch (error) {
  const databaseLimit =
    (error as { code?: string })?.code === 'ER_USER_LIMIT_REACHED';
  if (databaseLimit && process.env.LOG_VERBOSE !== 'true')
    console.error(
      '[Backend] MySQL atingiu um limite de recursos. Se for o limite de conexões por hora, aguarde a renovação da cota ou solicite a liberação à hospedagem.',
    );
  else {
    const databaseMessage = databaseStartupMessage(error);
    if (databaseMessage) console.error(`[Backend] ${databaseMessage}`);
    else
      console.error('Erro ao iniciar o Gestor IXTV NestJS:', safeError(error));
  }
  try {
    if (backend) await backend.close();
    else {
      stopDevReload();
      await closeSessionStores();
      await db.end();
    }
  } catch (cleanupError) {
    console.error('Erro ao encerrar após falha:', safeError(cleanupError));
  }
  process.exit(databaseLimit ? 78 : 1);
}
