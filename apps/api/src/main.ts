import { safeError } from './core/security/safeError.ts';
import path from 'node:path';
import { createApkLibrary } from './modules/downloads/apkLibrary.ts';
import { runtimeStorage } from './core/runtime/runtimeStorage.ts';
import { readDefaultSchedulerHealth } from './modules/monitoring/schedulerHealthDefaults.ts';
import { createDeliveryWatchdog } from './modules/monitoring/deliveryMonitoringDefaults.ts';
import { ensureDeliveryMonitoringSchema } from './modules/monitoring/deliveryMonitoringSchema.ts';
import { ensureErrorReportsSchema, recordErrorReport } from './modules/monitoring/errorReports.ts';
import { setErrorSink } from './core/lib/errorSink.ts';
import { ensureClientHistorySchema } from './modules/clients/clientHistory.ts';
import { ensureGrowthSchema } from './modules/growth/growthSchema.ts';
import { ensureWhatsappDeliverySchema } from './modules/whatsapp/messageDeliveryStatus.ts';
import { stopWhenSupervisorExits } from './core/runtime/supervisorLifecycle.ts';
import { createInlineAutomations } from './modules/automation/inlineAutomations.ts';
import { automationsEnabled } from './core/security/automationPolicy.ts';
import { listarRenovacoesPendentes } from './modules/clients/renovacoesPendentes.ts';
import bcrypt from 'bcryptjs';
import { createLoginAttempts } from './modules/auth/loginAttempts.ts';
import { recordSecurityEvent } from './core/security/runtimeSecurity.ts';
import { twoFactor } from './modules/auth/twoFactorDefaults.ts';
import { createDefaultFeatures } from './bootstrap/workflow-defaults.ts';
import { urlPagamentoDoCliente } from './modules/payments/payment-defaults.ts';
import { createDefaultPaymentWorkflow } from './modules/payments/payment-defaults.ts';
import { createDefaultPaymentConfirmation } from './modules/payments/confirmation-defaults.ts';
import { createDefaultClientMutationWorkflow } from './modules/clients/client-defaults.ts';
import { createBackend } from './bootstrap/create-backend.ts';
import { createApplication } from './app.ts';
import { env } from './core/config/env.ts';
import { db, queryRows, queryOne, execute } from './core/db/mysql.ts';
import {
  databaseStartupMessage,
  waitForDatabase,
} from './core/db/startup.ts';
import {
  jaSemeou,
  marcarSemeado,
} from './modules/catalogs/catalogSeeds.ts';
import { aplicativosConfig } from './core/config/catalogs.ts';
import { dispositivosConfig } from './core/config/catalogs.ts';
import { createErrorHandler } from './core/middleware/errorHandler.ts';
import { closeSessionStores } from './core/db/sessionStore.ts';
import {
  startBackupScheduler,
  stopBackupScheduler,
} from './modules/backup/backupScheduler.ts';
import { rodarBackupAgendado } from './modules/backup/backup.ts';
import { appTodayIso } from '../../../shared/dates.ts';
import { startupLine } from '../../../shared/server/startupLog.ts';
import { createAutomationLeader } from './core/runtime/automationLeader.ts';
import { createLogger } from './core/lib/logger.ts';
import { createTransactionHistoryRetention } from './modules/transactions/transactionHistoryRetention.ts';

const { app: application } = createApplication();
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
    (await import('./bootstrap/automation-jobs.ts')).createAutomationJobs(),
  onReady: () =>
    process.env.GESTOR_COMPACT_LOGS === 'true'
      ? console.log('[Automações] Prontas no processo do backend.')
      : startupLine('  Automações prontas no backend'),
  onError: (error) =>
    console.error(
      '[Automações] Falha ao iniciar no backend:',
      safeError(error),
    ),
});
function runAutomations() {
  // O backup acompanha o backend, independentemente dos envios automáticos.
  startBackupScheduler();
  transactionRetention.start();
  if (!env.localMode) deliveryWatchdog.start();
  void inlineAutomations.start();
}
async function stopRunningAutomations() {
  await Promise.all([
    stopBackupScheduler(),
    transactionRetention.stop(),
    deliveryWatchdog.stop(),
    inlineAutomations.stop(),
  ]);
}
const outsideLeaderElection = env.localMode || env.nodeEnv === 'development';
// Com duas cópias do site no ar, só a que segura a trava roda as automações.
const automationLeader = createAutomationLeader({
  connect: () => db.getConnection(),
  start: runAutomations,
  stop: stopRunningAutomations,
  log: (text) =>
    process.env.GESTOR_COMPACT_LOGS === 'true'
      ? console.log(text.trim())
      : startupLine(text),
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
      queryRows,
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
      await ensureWhatsappDeliverySchema();
      // Erros do logger e das requisições passam a aparecer em /admin/erros.
      await ensureErrorReportsSchema();
      setErrorSink(recordErrorReport);
      await ensureClientHistorySchema(execute, queryRows);
      // Cupons, indicações e o desconto gravado nos pagamentos.
      await ensureGrowthSchema();
      if (env.localMode && process.env.GESTOR_COMPACT_LOGS !== 'true') {
        console.log('Modo local: automações desativadas; sessões em memória.');
      }
    },
    checkDatabase: () => db.query({ sql: 'SELECT 1', timeout: 5000 }),
    schedulerStatus: readDefaultSchedulerHealth,
    startAutomations() {
      // O site local e o de desenvolvimento usam o banco de produção: nunca
      // disputam a trava, senão poderiam segurá-la e deixar a produção sem
      // automações (o dev roda com LOCAL_MODE=false, por isso o nodeEnv).
      if (outsideLeaderElection) runAutomations();
      else void automationLeader.start();
    },
    async stopAutomations() {
      if (outsideLeaderElection) await stopRunningAutomations();
      else await automationLeader.stop();
    },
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
  if (process.env.GESTOR_COMPACT_LOGS === 'true') console.log('[Backend] Pronto.');
  else startupLine('  Backend pronto');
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
      await closeSessionStores();
      await db.end();
    }
  } catch (cleanupError) {
    console.error('Erro ao encerrar após falha:', safeError(cleanupError));
  }
  process.exit(databaseLimit ? 78 : 1);
}
