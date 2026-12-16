// Rotas de "Erros do sistema" num Express de verdade, com o banco trocado por
// um falso (mock.module): POST /api/erros e GET /admin/erros.
import { test, mock, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const writes: [string, Record<string, unknown>][] = [];
let rows: Record<string, unknown>[] = [];
const url = (path: string) => new URL(path, import.meta.url).href;
mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: {
    execute: async (sql: string, params = {}) => {
      writes.push([sql.replace(/\s+/g, ' ').trim(), params]);
      return { affectedRows: 1 };
    },
    queryRows: async () => rows,
    queryOne: async () => null,
  },
});
mock.module(url('../apps/api/src/core/config/env.ts'), {
  namedExports: { env: { appUrl: 'https://ixstreaming.com.br/' } },
});
const { installErrorReportRoutes } = await import('../apps/api/src/modules/monitoring/errorReports.ts');

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  (req as any).session = { user: { id: 7 } };
  res.locals.user = { id: 7, name: 'Admin', isAdmin: true };
  res.locals.csrfToken = 'token';
  next();
});
installErrorReportRoutes(app, (_req, _res, next) => next());
const server = app.listen(0);
after(() => server.close());
const base = `http://127.0.0.1:${(server.address() as any).port}`;
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

test('relato do próprio site é gravado limpo e agrupado', async () => {
  writes.length = 0;
  const response = await fetch(`${base}/api/erros`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', 'User-Agent': 'Teste/1.0' },
    body: JSON.stringify({ message: 'TypeError: falhou em /p/AbC123xyz', stack: 'at x (app.js:1:2)', path: '/clientes?busca=Ana' }),
  });
  assert.equal(response.status, 204);
  await flush();
  const insert = writes.find(([sql]) => sql.startsWith('INSERT INTO error_reports'));
  assert.ok(insert, 'deveria gravar');
  assert.match(insert[0], /ON DUPLICATE KEY UPDATE occurrences = LEAST\(occurrences \+ 1/);
  assert.deepEqual(
    { ...insert[1], fingerprint: undefined },
    { fingerprint: undefined, source: 'navegador', message: 'TypeError: falhou em /p/…', stack: 'at x (app.js:1:2)', path: '/clientes', userAgent: 'Teste/1.0', userId: 7 },
  );
  assert.ok(writes.some(([sql]) => sql.startsWith('CREATE TABLE IF NOT EXISTS error_reports')));
});

test('relato de outro site responde igual, mas não grava', async () => {
  writes.length = 0;
  const response = await fetch(`${base}/api/erros`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.com' },
    body: JSON.stringify({ message: 'spam' }),
  });
  assert.equal(response.status, 204);
  await flush();
  assert.equal(writes.filter(([sql]) => sql.startsWith('INSERT')).length, 0);
});

test('a tela do admin recebe só os campos do contrato', async () => {
  rows = [{
    id: 1, source: 'servidor', message: '[agendador] erro', stack: '{"code":"ETIMEDOUT"}', path: null,
    userAgent: null, userId: null, occurrences: '3', firstSeen: '2026-03-10 15:00:00.000',
    lastSeen: '2026-03-10 18:30:00.000', recent: 1, extra: 'não deve sair',
  }];
  const response = await fetch(`${base}/admin/erros`, { headers: { 'x-gestor-page': '1' } });
  const data = await response.json();
  assert.equal(data.view, 'pages/erros');
  assert.equal(data.title, 'Erros do sistema');
  assert.deepEqual(data.reports, [{
    id: 1, source: 'servidor', message: '[agendador] erro', stack: '{"code":"ETIMEDOUT"}', path: null,
    userAgent: null, userId: null, occurrences: 3,
    // UTC no banco, horário de São Paulo na tela.
    firstSeen: '10/03/2026, 12:00', lastSeen: '10/03/2026, 15:30', recent: true,
  }]);
  assert.deepEqual(data.user, { id: 7, name: 'Admin', isAdmin: true });
});

test('erro vindo de robô de busca responde igual, mas não grava', async () => {
  writes.length = 0;
  const response = await fetch(`${base}/api/erros`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', 'User-Agent': 'Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0; 360Spider' },
    body: JSON.stringify({ message: 'ChunkLoadError: Loading chunk 8974 failed.', path: '/' }),
  });
  assert.equal(response.status, 204);
  await flush();
  assert.equal(writes.filter(([sql]) => sql.startsWith('INSERT')).length, 0);
});
