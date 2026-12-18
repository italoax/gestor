// "Esqueceu a senha?": a pessoa informa o e-mail da conta e recebe um link
// que vale 30 minutos e uma única vez. O banco guarda só o hash do link. Só
// e-mails cadastrados recebem o link, e a tela diz o que aconteceu (e-mail não
// cadastrado, pedido repetido, envio feito). Trocar a senha encerra as sessões
// abertas da conta.
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { execute, queryOne, queryRows, withTransaction } from '../../core/db/mysql.ts';
import { env } from '../../core/config/env.ts';
import { mailConfigured, sendMail } from '../../core/lib/mailer.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import { recordSecurityEvent } from '../../core/security/runtimeSecurity.ts';

export const RESET_TTL_MINUTES = 30;
// Um pedido por conta a cada 2 minutos: evita encher a caixa de alguém.
const RESET_COOLDOWN_MINUTES = 2;
export const RESET_MESSAGES = {
  sent: 'Enviamos um link para o seu e-mail. Ele vale por 30 minutos. Confira também a caixa de spam.',
  not_found: 'Este e-mail não está cadastrado. Confira o endereço ou fale com o administrador.',
  throttled: 'Já enviamos um link há pouco. Aguarde 2 minutos e confira sua caixa de entrada e o spam.',
  mail_disabled: 'O envio de e-mail ainda não está configurado. Fale com o administrador.',
  failed: 'Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos.',
} as const;
export type ResetResult = keyof typeof RESET_MESSAGES;
const INVALID_LINK = 'Este link é inválido ou já venceu. Peça um novo em "Esqueceu a senha?".';

let ready: Promise<void> | undefined;
export function ensurePasswordResetSchema() {
  return (ready ??= execute(`CREATE TABLE IF NOT EXISTS password_resets (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    UNIQUE KEY password_resets_token (token_hash),
    INDEX password_resets_user (user_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
    .then(() => {})
    .catch((error) => {
      ready = undefined;
      throw error;
    }));
}

export function normalizeResetEmail(value: unknown) {
  const email = String(value ?? '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

// Link em base64url (43 caracteres); no banco vai só o SHA-256.
export function newResetToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashResetToken(token) };
}

export function hashResetToken(token: unknown) {
  const value = String(token ?? '');
  return /^[A-Za-z0-9_-]{43}$/.test(value)
    ? createHash('sha256').update(value).digest('hex')
    : '';
}

// Mesma regra da tela Configurações.
export function passwordProblem(password: unknown, confirm: unknown) {
  if (typeof password !== 'string' || !password) return 'Informe a nova senha.';
  if (Array.from(password).length < 15) return 'A nova senha deve ter pelo menos 15 caracteres.';
  if (Buffer.byteLength(password, 'utf8') > 72) return 'A nova senha deve ter no máximo 72 bytes.';
  if (password !== confirm) return 'A confirmação não confere com a nova senha.';
  return '';
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function resetEmail(name: string, link: string) {
  const hello = name ? `Olá, ${name}!` : 'Olá!';
  const text = `${hello}

Recebemos um pedido para criar uma nova senha no Gestor IXTV.
Abra o link abaixo em até ${RESET_TTL_MINUTES} minutos:

${link}

Se não foi você, ignore este e-mail: sua senha continua a mesma.`;
  const html = `<p>${escapeHtml(hello)}</p>
<p>Recebemos um pedido para criar uma nova senha no <strong>Gestor IXTV</strong>.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#7b3596;color:#fff;text-decoration:none;font-weight:600">Criar nova senha</a></p>
<p>O link vale por ${RESET_TTL_MINUTES} minutos e só pode ser usado uma vez.</p>
<p style="color:#666">Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>`;
  return { subject: 'Crie uma nova senha no Gestor IXTV', text, html };
}

function log(event: string, data: Record<string, unknown> = {}) {
  console.info(JSON.stringify({ event, at: new Date().toISOString(), ...data }));
}

// Envia o link para cada conta com este e-mail e diz o que aconteceu.
export async function requestPasswordReset(email: string): Promise<ResetResult> {
  await ensurePasswordResetSchema();
  const users = await queryRows(
    'SELECT id, name, email FROM users WHERE LOWER(email) = :email LIMIT 5',
    { email },
  );
  if (!users.length) return 'not_found';
  if (!mailConfigured()) {
    log('password_reset.mail_disabled');
    return 'mail_disabled';
  }
  let result: ResetResult = 'throttled';
  for (const user of users) {
    const userId = Number(user.id);
    const recent = await queryOne(
      `SELECT id FROM password_resets
        WHERE user_id = :userId AND created_at > NOW() - INTERVAL ${RESET_COOLDOWN_MINUTES} MINUTE
        LIMIT 1`,
      { userId },
    );
    if (recent) {
      log('password_reset.throttled', { userId });
      continue;
    }
    const { token, hash } = newResetToken();
    // Um link de cada vez: o pedido novo derruba os anteriores.
    await execute(
      'UPDATE password_resets SET used_at = NOW() WHERE user_id = :userId AND used_at IS NULL',
      { userId },
    );
    await execute(
      `INSERT INTO password_resets (user_id, token_hash, created_at, expires_at)
       VALUES (:userId, :hash, NOW(), NOW() + INTERVAL ${RESET_TTL_MINUTES} MINUTE)`,
      { userId, hash },
    );
    const link = `${env.appUrl.replace(/\/$/, '')}/login/redefinir?token=${token}`;
    await sendMail({ to: String(user.email), ...resetEmail(String(user.name || ''), link) });
    log('password_reset.sent', { userId });
    result = 'sent';
  }
  return result;
}

async function findValidReset(hash: string) {
  if (!hash) return null;
  await ensurePasswordResetSchema();
  return queryOne(
    `SELECT id, user_id AS userId FROM password_resets
      WHERE token_hash = :hash AND used_at IS NULL AND expires_at > NOW() LIMIT 1`,
    { hash },
  );
}

// Troca a senha numa transação: o link é marcado como usado na mesma hora,
// então dois envios simultâneos não usam o mesmo link.
export async function completePasswordReset(hash: string, password: string) {
  if (!hash) return null;
  await ensurePasswordResetSchema();
  const passwordHash = await bcrypt.hash(password, 12);
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id, user_id AS userId FROM password_resets
        WHERE token_hash = :hash AND used_at IS NULL AND expires_at > NOW()
        LIMIT 1 FOR UPDATE`,
      { hash },
    );
    const reset = (rows as any[])[0];
    if (!reset) return null;
    const userId = Number(reset.userId);
    // Nova senha + session_version: todas as sessões abertas da conta caem.
    const [result] = await conn.execute(
      'UPDATE users SET password_hash = :passwordHash, session_version = session_version + 1 WHERE id = :userId',
      { passwordHash, userId },
    );
    if ((result as any).affectedRows !== 1) return null;
    await conn.execute(
      'UPDATE password_resets SET used_at = NOW() WHERE user_id = :userId AND used_at IS NULL',
      { userId },
    );
    return userId;
  });
}

export function installPasswordResetRoutes(app, rateLimit) {
  app.post('/login/esqueci', rateLimit, async (req, res) => {
    const email = normalizeResetEmail(req.body?.email);
    if (!email) {
      req.flash('error', 'Informe o e-mail da sua conta.');
      return res.redirect(303, '/login?esqueci=1');
    }
    let result: ResetResult;
    try {
      result = await requestPasswordReset(email);
    } catch (error) {
      console.error(JSON.stringify({ event: 'password_reset.failed', code: (error as any)?.code || 'FAILED' }));
      result = 'failed';
    }
    req.flash(result === 'sent' ? 'success' : 'error', RESET_MESSAGES[result]);
    // Com erro, a tela volta com o campo de e-mail aberto para corrigir.
    res.redirect(303, result === 'sent' ? '/login' : '/login?esqueci=1');
  });
  app.get('/login/redefinir', async (req, res, next) => {
    try {
      // O link leva o código na URL: ele não vai junto para outros sites.
      res.set('Referrer-Policy', 'no-referrer');
      if (req.session.user) return res.redirect('/dashboard');
      const token = String(req.query.token ?? '');
      const valid = Boolean(await findValidReset(hashResetToken(token)));
      sendPage(res, 'pages/redefinir-senha', {
        title: 'Criar nova senha',
        token: valid ? token : '',
        valid,
      });
    } catch (error) {
      next(error);
    }
  });
  app.post('/login/redefinir', rateLimit, async (req, res, next) => {
    try {
      const token = String(req.body?.token ?? '');
      const hash = hashResetToken(token);
      const back = hash ? `/login/redefinir?token=${encodeURIComponent(token)}` : '/login';
      const problem = passwordProblem(req.body?.password, req.body?.password_confirm);
      if (problem) {
        req.flash('error', problem);
        return res.redirect(303, back);
      }
      const userId = await completePasswordReset(hash, req.body.password);
      if (!userId) {
        req.flash('error', INVALID_LINK);
        return res.redirect(303, '/login');
      }
      await recordSecurityEvent('credentials.changed', { userId, ip: req.ip, reason: 'password_reset' });
      req.flash('success', 'Senha alterada. Entre com a nova senha.');
      res.redirect(303, '/login');
    } catch (error) {
      next(error);
    }
  });
}
