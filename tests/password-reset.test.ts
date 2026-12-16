// "Esqueceu a senha?": link por e-mail, banco e SMTP trocados por falsos.
import { test, mock, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createHash } from 'node:crypto';

const url = (path: string) => new URL(path, import.meta.url).href;
const writes: [string, Record<string, any>][] = [];
let users: Record<string, unknown>[] = [];
let recent: unknown = null;
let validReset: Record<string, unknown> | null = null;
let mailOn = true;
let failMail = false;
const mails: { to: string; subject: string; text: string; html: string }[] = [];
const events: [string, Record<string, unknown>][] = [];
const tx: [string, Record<string, any>][] = [];
let txReset: Record<string, unknown> | null = null;

const clean = (sql: string) => sql.replace(/\s+/g, ' ').trim();
mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: {
    execute: async (sql: string, params = {}) => {
      writes.push([clean(sql), params]);
      return { affectedRows: 1 };
    },
    queryRows: async () => users,
    queryOne: async (sql: string) =>
      clean(sql).includes('created_at > NOW()') ? recent : validReset,
    withTransaction: async (fn) =>
      fn({
        query: async (sql: string, params) => {
          tx.push([clean(sql), params]);
          return [txReset ? [txReset] : []];
        },
        execute: async (sql: string, params) => {
          tx.push([clean(sql), params]);
          return [{ affectedRows: 1 }];
        },
      }),
  },
});
mock.module(url('../apps/api/src/core/config/env.ts'), {
  namedExports: { env: { appUrl: 'https://ixstreaming.com.br/' } },
});
mock.module(url('../apps/api/src/core/lib/mailer.ts'), {
  namedExports: {
    mailConfigured: () => mailOn,
    sendMail: async (message) => {
      if (failMail) throw Object.assign(new Error('smtp'), { code: 'ECONNECTION' });
      mails.push(message);
      return true;
    },
  },
});
mock.module(url('../apps/api/src/core/security/runtimeSecurity.ts'), {
  namedExports: {
    recordSecurityEvent: async (event: string, input: Record<string, unknown>) => {
      events.push([event, input]);
    },
  },
});
mock.module(url('../apps/api/src/core/web/pageResponse.ts'), {
  namedExports: {
    sendPage: (res, view: string, data: Record<string, unknown>) => res.json({ view, ...data }),
  },
});

const reset = await import('../apps/api/src/modules/auth/passwordReset.ts');

const flashes: [string, string][] = [];
const app = express();
app.use(express.urlencoded({ extended: false }));
app.use((req, _res, next) => {
  (req as any).session = {};
  (req as any).flash = (type: string, message: string) => flashes.push([type, message]);
  next();
});
reset.installPasswordResetRoutes(app, (_req, _res, next) => next());
const server = app.listen(0);
after(() => server.close());
const base = `http://127.0.0.1:${(server.address() as any).port}`;
const post = (path: string, body: Record<string, string>) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });

beforeEach(() => {
  writes.length = 0;
  mails.length = 0;
  flashes.length = 0;
  events.length = 0;
  tx.length = 0;
  users = [];
  recent = null;
  validReset = null;
  txReset = null;
  mailOn = true;
  failMail = false;
});

test('e-mail, link e senha seguem as regras', () => {
  assert.equal(reset.normalizeResetEmail('  Ana@Exemplo.COM '), 'ana@exemplo.com');
  assert.equal(reset.normalizeResetEmail('sem-arroba'), '');
  assert.equal(reset.normalizeResetEmail(`${'a'.repeat(250)}@x.com`), '');
  const { token, hash } = reset.newResetToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(hash, createHash('sha256').update(token).digest('hex'));
  assert.equal(reset.hashResetToken('curto'), '');
  assert.equal(reset.hashResetToken("x' OR 1=1 --"), '');
  assert.match(reset.passwordProblem('curta', 'curta'), /15 caracteres/);
  assert.match(reset.passwordProblem('a'.repeat(15), 'b'.repeat(15)), /confirmação/);
  assert.match(reset.passwordProblem('ç'.repeat(40), 'ç'.repeat(40)), /72 bytes/);
  assert.equal(reset.passwordProblem('uma senha bem longa', 'uma senha bem longa'), '');
});

test('o e-mail escapa o nome e leva o link', () => {
  const mail = reset.resetEmail('<b>Ana</b>', 'https://site/login/redefinir?token=abc');
  assert.doesNotMatch(mail.html, /<b>Ana<\/b>/);
  assert.match(mail.html, /href="https:\/\/site\/login\/redefinir\?token=abc"/);
  assert.match(mail.text, /30 minutos/);
});

test('conta encontrada recebe o link; o banco guarda só o hash', async () => {
  users = [{ id: 7, name: 'Ana', email: 'ana@exemplo.com' }];
  const response = await post('/login/esqueci', { email: 'Ana@Exemplo.com' });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/login');
  assert.deepEqual(flashes, [['success', reset.RESET_MESSAGES.sent]]);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'ana@exemplo.com');
  const token = /token=([A-Za-z0-9_-]{43})/.exec(mails[0].text)?.[1];
  assert.ok(token);
  assert.match(mails[0].text, /^Olá, Ana!/);
  assert.match(mails[0].text, /https:\/\/ixstreaming\.com\.br\/login\/redefinir\?token=/);
  const insert = writes.find(([sql]) => sql.startsWith('INSERT INTO password_resets'));
  assert.ok(insert);
  assert.equal(insert[1].hash, createHash('sha256').update(token).digest('hex'));
  assert.ok(!JSON.stringify(writes).includes(token), 'o link em si não vai para o banco');
  // O pedido novo derruba os links anteriores.
  assert.ok(writes.some(([sql]) => sql.startsWith('UPDATE password_resets SET used_at = NOW()')));
});

test('e-mail não cadastrado é avisado e nada é enviado', async () => {
  const response = await post('/login/esqueci', { email: 'ninguem@exemplo.com' });
  assert.equal(response.headers.get('location'), '/login?esqueci=1');
  assert.equal(mails.length, 0);
  assert.deepEqual(flashes, [['error', reset.RESET_MESSAGES.not_found]]);
  assert.equal(writes.filter(([sql]) => sql.startsWith('INSERT')).length, 0);
});

test('pedido repetido em 2 minutos e SMTP desligado não enviam', async () => {
  users = [{ id: 7, name: 'Ana', email: 'ana@exemplo.com' }];
  recent = { id: 1 };
  await post('/login/esqueci', { email: 'ana@exemplo.com' });
  assert.equal(mails.length, 0);
  assert.deepEqual(flashes.pop(), ['error', reset.RESET_MESSAGES.throttled]);
  recent = null;
  mailOn = false;
  await post('/login/esqueci', { email: 'ana@exemplo.com' });
  assert.equal(mails.length, 0);
  assert.deepEqual(flashes.pop(), ['error', reset.RESET_MESSAGES.mail_disabled]);
  assert.equal(writes.filter(([sql]) => sql.startsWith('INSERT')).length, 0);
});

test('falha no SMTP é avisada, sem dizer que enviou', async () => {
  users = [{ id: 7, name: 'Ana', email: 'ana@exemplo.com' }];
  failMail = true;
  const response = await post('/login/esqueci', { email: 'ana@exemplo.com' });
  assert.equal(response.headers.get('location'), '/login?esqueci=1');
  assert.deepEqual(flashes, [['error', reset.RESET_MESSAGES.failed]]);
});

test('e-mail inválido pede o e-mail de novo', async () => {
  await post('/login/esqueci', { email: 'abc' });
  assert.deepEqual(flashes, [['error', 'Informe o e-mail da sua conta.']]);
});

test('a página do link diz se ele vale e só devolve o código válido', async () => {
  const token = reset.newResetToken().token;
  validReset = { id: 1, userId: 7 };
  let page = await (await fetch(`${base}/login/redefinir?token=${token}`)).json();
  assert.deepEqual([page.view, page.valid, page.token], ['pages/redefinir-senha', true, token]);
  validReset = null;
  page = await (await fetch(`${base}/login/redefinir?token=${token}`)).json();
  assert.deepEqual([page.valid, page.token], [false, '']);
});

test('link válido troca a senha, derruba as sessões e é usado uma vez', async () => {
  const token = reset.newResetToken().token;
  txReset = { id: 1, userId: 7 };
  const response = await post('/login/redefinir', {
    token,
    password: 'uma senha bem longa',
    password_confirm: 'uma senha bem longa',
  });
  assert.equal(response.headers.get('location'), '/login');
  const update = tx.find(([sql]) => sql.startsWith('UPDATE users'));
  assert.ok(update);
  assert.match(update[0], /session_version = session_version \+ 1/);
  assert.equal(update[1].userId, 7);
  assert.match(update[1].passwordHash, /^\$2[aby]\$12\$/);
  assert.ok(tx.some(([sql]) => sql.startsWith('UPDATE password_resets SET used_at = NOW()')));
  assert.match(tx[0][0], /used_at IS NULL AND expires_at > NOW\(\) LIMIT 1 FOR UPDATE/);
  assert.deepEqual(events, [['credentials.changed', { userId: 7, ip: events[0][1].ip, reason: 'password_reset' }]]);
  assert.deepEqual(flashes, [['success', 'Senha alterada. Entre com a nova senha.']]);
});

test('link vencido ou usado não troca a senha', async () => {
  const token = reset.newResetToken().token;
  await post('/login/redefinir', {
    token,
    password: 'uma senha bem longa',
    password_confirm: 'uma senha bem longa',
  });
  assert.equal(tx.filter(([sql]) => sql.startsWith('UPDATE users')).length, 0);
  assert.match(flashes[0][1], /inválido ou já venceu/);
});

test('senha fraca volta para o mesmo link, sem tocar no banco', async () => {
  const token = reset.newResetToken().token;
  const response = await post('/login/redefinir', { token, password: 'curta', password_confirm: 'curta' });
  assert.equal(response.headers.get('location'), `/login/redefinir?token=${token}`);
  assert.equal(tx.length, 0);
  assert.match(flashes[0][1], /15 caracteres/);
});
