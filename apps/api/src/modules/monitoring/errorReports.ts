// "Erros do sistema": grava os erros do servidor e do navegador numa tabela
// própria (o mesmo erro vira uma linha com contador) e mostra para o admin em
// /admin/erros. Nada sai do servidor.
import { execute, queryRows } from '../../core/db/mysql.ts';
import { env } from '../../core/config/env.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import {
  isBotUserAgent,
  isSameOriginReport,
  normalizeErrorReport,
  type ErrorReportInput,
} from './errorReportFormat.ts';

const RETENTION_DAYS = 30;
const MAX_ROWS = 2000;

let ready: Promise<void> | undefined;
export function ensureErrorReportsSchema() {
  return (ready ??= execute(`CREATE TABLE IF NOT EXISTS error_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    fingerprint CHAR(40) NOT NULL,
    source VARCHAR(16) NOT NULL,
    message VARCHAR(500) NOT NULL,
    stack TEXT NULL,
    path VARCHAR(300) NULL,
    user_agent VARCHAR(300) NULL,
    user_id BIGINT UNSIGNED NULL,
    occurrences INT UNSIGNED NOT NULL DEFAULT 1,
    first_seen DATETIME(3) NOT NULL,
    last_seen DATETIME(3) NOT NULL,
    UNIQUE KEY error_reports_fingerprint (fingerprint),
    INDEX error_reports_last_seen (last_seen)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
    .then(() => {})
    .catch((error) => {
      ready = undefined;
      throw error;
    }));
}

let writes = 0;
export async function recordErrorReport(input: ErrorReportInput) {
  const report = normalizeErrorReport(input);
  if (!report) return;
  await ensureErrorReportsSchema();
  await execute(
    `INSERT INTO error_reports
       (fingerprint, source, message, stack, path, user_agent, user_id, occurrences, first_seen, last_seen)
     VALUES (:fingerprint, :source, :message, :stack, :path, :userAgent, :userId, 1, NOW(3), NOW(3))
     ON DUPLICATE KEY UPDATE occurrences = LEAST(occurrences + 1, 4294967295),
       last_seen = NOW(3), stack = VALUES(stack), path = VALUES(path),
       user_agent = VALUES(user_agent), user_id = VALUES(user_id)`,
    report,
  );
  // Limpeza de vez em quando: some o que não se repete há 30 dias e a tabela
  // nunca passa de MAX_ROWS linhas, mesmo com uma enxurrada de erros diferentes.
  if (++writes % 50 === 1) await pruneErrorReports();
}

export async function pruneErrorReports() {
  await execute(
    `DELETE FROM error_reports WHERE last_seen < DATE_SUB(NOW(3), INTERVAL ${RETENTION_DAYS} DAY)`,
  );
  await execute(
    `DELETE FROM error_reports WHERE id NOT IN (
       SELECT id FROM (SELECT id FROM error_reports ORDER BY last_seen DESC LIMIT ${MAX_ROWS}) recentes)`,
  );
}

const saoPaulo = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
// O banco grava em UTC (sessão MySQL em 'Z'); a tela mostra o horário de São Paulo.
function brasilia(value: unknown) {
  const date = new Date(`${String(value).replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? '' : saoPaulo.format(date);
}

export async function listErrorReports(limit = 200) {
  await ensureErrorReportsSchema();
  const rows = await queryRows(
    `SELECT id, source, message, stack, path, user_agent AS userAgent, user_id AS userId,
            occurrences, first_seen AS firstSeen, last_seen AS lastSeen,
            last_seen >= DATE_SUB(NOW(3), INTERVAL 1 DAY) AS recent
       FROM error_reports ORDER BY last_seen DESC LIMIT ${Number(limit) | 0}`,
  );
  return rows.map((row) => ({
    ...row,
    occurrences: Number(row.occurrences),
    recent: Boolean(Number(row.recent)),
    firstSeen: brasilia(row.firstSeen),
    lastSeen: brasilia(row.lastSeen),
  }));
}

// Apaga um erro já resolvido. Se ele voltar a acontecer, reaparece na lista.
export async function deleteErrorReport(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return;
  await ensureErrorReportsSchema();
  await execute('DELETE FROM error_reports WHERE id = ?', [id]);
}

// POST /api/erros (público: erros também acontecem no login e no pagamento)
// e GET /admin/erros (a trava de admin em /admin já foi aplicada antes).
export function installErrorReportRoutes(app, rateLimit) {
  app.post('/api/erros', rateLimit, (req, res) => {
    // Sempre 204: quem testa o endereço não descobre o que foi aceito.
    res.status(204).end();
    const sameOrigin = isSameOriginReport(
      { secFetchSite: req.get('sec-fetch-site'), origin: req.get('origin') },
      env.appUrl,
    );
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    // Robôs não contam: o erro deles não aparece para clientes nem revendedores.
    if (!sameOrigin || isBotUserAgent(req.get('user-agent'))) return;
    void recordErrorReport({
      source: 'navegador',
      message: body.message,
      stack: body.stack,
      path: body.path,
      userAgent: req.get('user-agent'),
      userId: req.session?.user?.id,
    }).catch((error) =>
      console.error(JSON.stringify({ event: 'error_report.failed', code: error?.code || 'FAILED' })),
    );
  });
  app.get('/admin/erros', async (_req, res, next) => {
    try {
      sendPage(res, 'pages/erros', {
        title: 'Erros do sistema',
        subtitle: 'Falhas do servidor e das telas nos últimos 30 dias',
        reports: await listErrorReports(),
      });
    } catch (error) {
      next(error);
    }
  });
  app.post('/admin/erros/:id/apagar', async (req, res, next) => {
    try {
      await deleteErrorReport(Number(req.params.id));
      res.redirect(303, '/admin/erros');
    } catch (error) {
      next(error);
    }
  });
}
