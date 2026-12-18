// Login em etapas: entrar com e-mail ou usuário, e "Receber código por
// e-mail" no lugar da senha. Banco e SMTP trocados por falsos.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (path: string) => new URL(path, import.meta.url).href;
const clean = (sql: string) => sql.replace(/\s+/g, ' ').trim();
const writes: [string, Record<string, any>][] = [];
let users: Record<string, unknown>[] = [];
let recent: unknown = null;
let stored: Record<string, unknown> | null = null;
let accountRow: Record<string, unknown> | null = null;
let usedRows = 1;
let mailOn = true;
const mails: { to: string; subject: string; text: string; html: string }[] = [];

mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: {
    execute: async (sql: string, params = {}) => {
      writes.push([clean(sql), params]);
      return { affectedRows: clean(sql).startsWith('UPDATE login_codes SET used_at = NOW() WHERE id') ? usedRows : 1 };
    },
    queryRows: async () => users,
    queryOne: async (sql: string) => {
      const text = clean(sql);
      if (text.includes('INTERVAL 60 SECOND')) return recent;
      if (text.startsWith('SELECT id, code_hash')) return stored;
      return accountRow;
    },
  },
});
mock.module(url('../apps/api/src/core/lib/mailer.ts'), {
  namedExports: {
    mailConfigured: () => mailOn,
    sendMail: async (message) => {
      mails.push(message);
      return true;
    },
  },
});

const login = await import('../apps/api/src/modules/auth/loginCode.ts');
const { credentialRevision } = await import('../apps/api/src/modules/auth/sessionSecurity.ts');
const { AuthService } = await import('../apps/api/src/modules/auth/auth.service.ts');

const ana = {
  id: 7,
  name: 'Ana',
  username: 'ana',
  email: 'ana@exemplo.com',
  passwordHash: 'hash-ana',
  isAdmin: 0,
  sessionVersion: 1,
};

beforeEach(() => {
  writes.length = 0;
  mails.length = 0;
  users = [];
  recent = null;
  stored = null;
  accountRow = null;
  usedRows = 1;
  mailOn = true;
});

test('e-mail ou usuário, e o e-mail aparece mascarado', () => {
  assert.equal(login.normalizeIdentifier('  Ana@Exemplo.COM '), 'ana@exemplo.com');
  assert.equal(login.normalizeIdentifier(' Ana '), 'Ana');
  assert.equal(login.normalizeIdentifier(''), '');
  assert.equal(login.normalizeIdentifier('a'.repeat(61)), '');
  assert.equal(login.maskEmail('italo@gmail.com'), 'it***@gmail.com');
  assert.equal(login.maskEmail('a@x.com'), 'a***@x.com');
  assert.match(login.newLoginCode(), /^\d{6}$/);
});

test('o código vai para o e-mail e o banco guarda só o hash', async () => {
  users = [ana];
  const { result, challenge } = await login.requestLoginCode('ana', () => 1000);
  assert.equal(result, 'sent');
  assert.ok(challenge);
  assert.equal(challenge.userId, 7);
  assert.equal(challenge.destination, 'an***@exemplo.com');
  assert.equal(challenge.revision, credentialRevision(ana));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'ana@exemplo.com');
  const code = /é: (\d{6})/.exec(mails[0].text)?.[1];
  assert.ok(code);
  const insert = writes.find(([sql]) => sql.startsWith('INSERT INTO login_codes'));
  assert.ok(insert);
  assert.equal(insert[1].hash, login.hashLoginCode(7, challenge.secret, code));
  assert.ok(!JSON.stringify(writes).includes(`"${code}"`));
  // O pedido novo derruba o código anterior.
  assert.ok(writes.some(([sql]) => sql.startsWith('UPDATE login_codes SET used_at = NOW() WHERE user_id')));
});

test('conta inexistente, e-mail repetido, sem e-mail, SMTP desligado e pedido seguido', async () => {
  assert.equal((await login.requestLoginCode('ninguem')).result, 'not_found');
  users = [ana, { ...ana, id: 8, username: 'ana2' }];
  assert.equal((await login.requestLoginCode('ana@exemplo.com')).result, 'ambiguous');
  users = [{ ...ana, email: '' }];
  assert.equal((await login.requestLoginCode('ana')).result, 'no_email');
  users = [ana];
  mailOn = false;
  assert.equal((await login.requestLoginCode('ana')).result, 'mail_disabled');
  mailOn = true;
  recent = { id: 1 };
  assert.equal((await login.requestLoginCode('ana')).result, 'throttled');
  assert.equal(mails.length, 0);
});

test('código certo entra uma vez; errado, gasto ou de senha trocada não', async () => {
  users = [ana];
  const { challenge } = await login.requestLoginCode('ana');
  assert.ok(challenge);
  const code = /é: (\d{6})/.exec(mails[0].text)![1];
  stored = { id: 99, codeHash: login.hashLoginCode(7, challenge.secret, code) };
  accountRow = ana;
  assert.equal(await login.verifyLoginCode(challenge, '12345'), null);
  assert.equal(await login.verifyLoginCode(challenge, code === '000000' ? '000001' : '000000'), null);
  assert.equal((await login.verifyLoginCode(challenge, ` ${code} `))?.id, 7);
  usedRows = 0;
  assert.equal(await login.verifyLoginCode(challenge, code), null);
  usedRows = 1;
  accountRow = { ...ana, sessionVersion: 2 };
  assert.equal(await login.verifyLoginCode(challenge, code), null);
  // Código de outra sessão (outro segredo) não serve.
  accountRow = ana;
  assert.equal(await login.verifyLoginCode({ ...challenge, secret: 'outro' }, code), null);
});

test('o desafio vence em 10 minutos ou em 5 tentativas', () => {
  const base = { userId: 7, revision: 'r', secret: 's', destination: 'x', createdAt: 0, attempts: 0 };
  assert.equal(login.challengeActive(base, login.LOGIN_CODE_MS - 1), true);
  assert.equal(login.challengeActive(base, login.LOGIN_CODE_MS), false);
  assert.equal(login.challengeActive({ ...base, attempts: 5 }, 1), false);
  assert.equal(login.challengeActive(undefined, 1), false);
});

test('a senha entra com o usuário ou com o e-mail da conta', async () => {
  const consumed: number[] = [];
  const service = new AuthService({
    auth: {
      queryOne: async (_sql, params) => (params.username === 'ana' ? ana : null),
      queryRows: async (_sql, params) =>
        params.email === 'ana@exemplo.com'
          ? [{ ...ana, id: 6, username: 'ana-antiga', passwordHash: 'hash-velha' }, ana]
          : [],
      comparePassword: async (password, hash) => password === 'senha certa' && hash === 'hash-ana',
      loginAttempts: {
        consume: async (id) => {
          consumed.push(id);
          return true;
        },
        reset: async () => {},
      },
    },
  } as any);
  assert.equal((await service.authenticate('ana', 'senha certa'))?.id, 7);
  // Duas contas com o mesmo e-mail: a senha decide qual entra.
  assert.equal((await service.authenticate('Ana@Exemplo.com', 'senha certa'))?.username, 'ana');
  assert.equal(await service.authenticate('ana@exemplo.com', 'errada'), null);
  assert.equal(await service.authenticate('ninguem@exemplo.com', 'senha certa'), null);
  assert.equal(await service.authenticate('ana', ''), null);
  assert.ok(consumed.includes(6) && consumed.includes(7));
});
