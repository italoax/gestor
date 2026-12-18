// Entrar com código por e-mail: no lugar da senha, a pessoa recebe um código
// de 6 dígitos no e-mail da conta. O código vale 10 minutos, uma vez, e só no
// navegador que pediu: o banco guarda o hash do código junto com um segredo
// que fica na sessão. Um pedido novo derruba o código anterior.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { execute, queryOne, queryRows } from '../../core/db/mysql.ts';
import { mailConfigured, sendMail } from '../../core/lib/mailer.ts';
import { credentialRevision } from './sessionSecurity.ts';

export const LOGIN_CODE_TTL_MINUTES = 10;
export const LOGIN_CODE_MS = LOGIN_CODE_TTL_MINUTES * 60_000;
export const LOGIN_CODE_MAX_ATTEMPTS = 5;
// Um código por conta a cada minuto: evita encher a caixa de alguém.
const LOGIN_CODE_COOLDOWN_SECONDS = 60;

export const LOGIN_CODE_MESSAGES = {
  sent: 'Enviamos um código para o seu e-mail. Confira também a caixa de spam.',
  not_found: 'Não encontramos uma conta com este e-mail ou usuário.',
  ambiguous: 'Este e-mail está em mais de uma conta. Entre com o seu usuário.',
  no_email: 'Esta conta não tem e-mail cadastrado. Entre com a senha.',
  throttled: 'Já enviamos um código há pouco. Aguarde 1 minuto para pedir outro.',
  mail_disabled: 'O envio de e-mail ainda não está configurado. Entre com a senha.',
  failed: 'Não foi possível enviar o e-mail agora. Tente novamente ou entre com a senha.',
} as const;
export type LoginCodeResult = keyof typeof LOGIN_CODE_MESSAGES;

const USER_COLUMNS =
  'id, name, username, email, password_hash AS passwordHash, is_admin AS isAdmin, session_version AS sessionVersion';

let ready: Promise<void> | undefined;
export function ensureLoginCodeSchema() {
  return (ready ??= execute(`CREATE TABLE IF NOT EXISTS login_codes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    code_hash CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    INDEX login_codes_user (user_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
    .then(() => {})
    .catch((error) => {
      ready = undefined;
      throw error;
    }));
}

// O que a pessoa digitou na primeira etapa: e-mail (sem diferenciar
// maiúsculas) ou usuário (como está).
export function normalizeIdentifier(value: unknown) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 254) return '';
  return text.includes('@') ? text.toLowerCase() : text.length <= 60 ? text : '';
}

// Contas desse e-mail ou usuário. Um e-mail pode estar em mais de uma conta.
export async function findLoginUsers(identifier: string) {
  if (!identifier) return [];
  return identifier.includes('@')
    ? queryRows(`SELECT ${USER_COLUMNS} FROM users WHERE LOWER(email) = :email LIMIT 5`, {
        email: identifier,
      })
    : queryRows(`SELECT ${USER_COLUMNS} FROM users WHERE username = :username LIMIT 1`, {
        username: identifier,
      });
}

// "it***@gmail.com": mostra para onde foi sem expor o endereço inteiro.
export function maskEmail(email: string) {
  const [local, domain] = String(email).split('@');
  if (!local || !domain) return '';
  return `${local.slice(0, Math.min(2, local.length - 1) || 1)}***@${domain}`;
}

export function newLoginCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashLoginCode(userId: number, secret: string, code: string) {
  return createHash('sha256').update(`${userId}:${secret}:${code}`).digest('hex');
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function loginCodeEmail(name: string, code: string) {
  const hello = name ? `Olá, ${name}!` : 'Olá!';
  const text = `${hello}

Seu código para entrar no Gestor IXTV é: ${code}

Ele vale por ${LOGIN_CODE_TTL_MINUTES} minutos e só pode ser usado uma vez.
Se não foi você, ignore este e-mail e considere trocar sua senha.`;
  const html = `<p>${escapeHtml(hello)}</p>
<p>Seu código para entrar no <strong>Gestor IXTV</strong> é:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#3a1560">${code}</p>
<p>Ele vale por ${LOGIN_CODE_TTL_MINUTES} minutos e só pode ser usado uma vez.</p>
<p style="color:#666">Se não foi você, ignore este e-mail e considere trocar sua senha.</p>`;
  return { subject: `${code} é o seu código do Gestor IXTV`, text, html };
}

function log(event: string, data: Record<string, unknown> = {}) {
  console.info(JSON.stringify({ event, at: new Date().toISOString(), ...data }));
}

export type LoginCodeChallenge = {
  userId: number;
  revision: string;
  secret: string;
  destination: string;
  createdAt: number;
  attempts: number;
};

// Envia o código e devolve o desafio que vai para a sessão.
export async function requestLoginCode(
  identifier: string,
  now = Date.now,
): Promise<{ result: LoginCodeResult; challenge?: LoginCodeChallenge }> {
  const users = await findLoginUsers(identifier);
  if (!users.length) return { result: 'not_found' };
  if (users.length > 1) return { result: 'ambiguous' };
  const user = users[0];
  const userId = Number(user.id);
  const email = String(user.email ?? '').trim();
  if (!email.includes('@')) return { result: 'no_email' };
  if (!mailConfigured()) {
    log('login_code.mail_disabled');
    return { result: 'mail_disabled' };
  }
  await ensureLoginCodeSchema();
  const recent = await queryOne(
    `SELECT id FROM login_codes
      WHERE user_id = :userId AND created_at > NOW() - INTERVAL ${LOGIN_CODE_COOLDOWN_SECONDS} SECOND
      LIMIT 1`,
    { userId },
  );
  if (recent) {
    log('login_code.throttled', { userId });
    return { result: 'throttled' };
  }
  const code = newLoginCode();
  const secret = randomBytes(24).toString('base64url');
  await execute(
    'UPDATE login_codes SET used_at = NOW() WHERE user_id = :userId AND used_at IS NULL',
    { userId },
  );
  await execute(
    `INSERT INTO login_codes (user_id, code_hash, created_at, expires_at)
     VALUES (:userId, :hash, NOW(), NOW() + INTERVAL ${LOGIN_CODE_TTL_MINUTES} MINUTE)`,
    { userId, hash: hashLoginCode(userId, secret, code) },
  );
  await sendMail({ to: email, ...loginCodeEmail(String(user.name || ''), code) });
  log('login_code.sent', { userId });
  return {
    result: 'sent',
    challenge: {
      userId,
      revision: credentialRevision(user as Record<string, unknown>),
      secret,
      destination: maskEmail(email),
      createdAt: now(),
      attempts: 0,
    },
  };
}

export function challengeActive(challenge: LoginCodeChallenge | undefined, now = Date.now()) {
  return Boolean(
    challenge &&
      challenge.attempts < LOGIN_CODE_MAX_ATTEMPTS &&
      now - challenge.createdAt < LOGIN_CODE_MS,
  );
}

// Confere o código. Certo: marca como usado e devolve a conta.
export async function verifyLoginCode(challenge: LoginCodeChallenge, value: unknown) {
  const code = String(value ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return null;
  await ensureLoginCodeSchema();
  const row = await queryOne(
    `SELECT id, code_hash AS codeHash FROM login_codes
      WHERE user_id = :userId AND used_at IS NULL AND expires_at > NOW()
      ORDER BY id DESC LIMIT 1`,
    { userId: challenge.userId },
  );
  if (!row) return null;
  const expected = Buffer.from(String(row.codeHash), 'hex');
  const given = Buffer.from(hashLoginCode(challenge.userId, challenge.secret, code), 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  // Uso único: se outro envio já gastou o código, este não entra.
  const used = await execute(
    'UPDATE login_codes SET used_at = NOW() WHERE id = :id AND used_at IS NULL',
    { id: row.id },
  );
  if (used.affectedRows !== 1) return null;
  const user = await queryOne(`SELECT ${USER_COLUMNS} FROM users WHERE id = :id LIMIT 1`, {
    id: challenge.userId,
  });
  // Senha trocada ou sessões encerradas depois do pedido: o código não vale mais.
  if (!user) return null;
  const account = user as Record<string, unknown>;
  return credentialRevision(account) === challenge.revision ? account : null;
}
