import { databaseConnection } from '../security/databaseTls.ts';
import { PANEL_SESSION_IDLE_MS } from '../../modules/auth/sessionSecurity.ts';
import dotenv from 'dotenv';
const configuration = dotenv.config({
  quiet: true,
  path: process.env.GESTOR_ENV_FILE || '.env',
});
if (process.env.GESTOR_ENV_FILE && configuration.error)
  throw new Error(
    'Não foi possível carregar a configuração explícita do ambiente.',
  );
const DEV_SESSION_SECRET = 'dev-secret-change-me';
function pushContact(value: string | undefined) {
  const contact = (value ?? '').trim();
  if (!contact) return 'mailto:contato@gestor.local';
  return /^(mailto:|https?:)/i.test(contact) ? contact : `mailto:${contact}`;
}
const nodeEnv = process.env.NODE_ENV ?? 'development';
const sessionSecret = process.env.SESSION_SECRET ?? DEV_SESSION_SECRET;
// Em produção, subir com o secret padrão de dev permite qualquer um forjar cookie
// de sessão (sabendo o secret, cookies assinados são reproduzíveis). Falha alto
// e claro pra não ir pro ar inseguro por esquecimento de configurar o .env.
if (
  nodeEnv === 'production' &&
  (sessionSecret === DEV_SESSION_SECRET || sessionSecret.length < 32)
) {
  throw new Error(
    'SESSION_SECRET ausente ou muito curto em produção. Defina no .env uma string aleatória de pelo menos 32 caracteres.',
  );
}
// Cookie `secure` normalmente segue o NODE_ENV (production => HTTPS-only).
// COOKIE_SECURE permite configurar esse comportamento explicitamente.
const cookieSecure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === 'true' || process.env.COOKIE_SECURE === '1'
  : nodeEnv === 'production';
if (
  nodeEnv === 'production' &&
  (!cookieSecure || process.env.LOCAL_MODE === 'true')
) {
  throw new Error('Produção exige COOKIE_SECURE=true e LOCAL_MODE desativado.');
}
const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
if (nodeEnv === 'production') {
  try {
    const url = new URL(appUrl);
    if (url.protocol !== 'https:' || url.username || url.password)
      throw new Error();
  } catch {
    throw new Error(
      'APP_URL deve ser uma URL HTTPS válida, sem credenciais, em produção.',
    );
  }
}
function duration(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 60_000)
    throw new Error(
      `${name} deve conter milissegundos inteiros (mínimo 60000).`,
    );
  return value;
}
export const env = {
  localMode: process.env.LOCAL_MODE === 'true',
  runAutomations: process.env.AUTOMATIONS_ENABLED === 'true',
  workerPort: Number(process.env.WORKER_PORT || 3002),
  nodeEnv,
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST || undefined,
  appUrl,
  sessionSecret,
  cookieSecure,
  trustedProxyCidrs: process.env.TRUSTED_PROXY_CIDRS || 'loopback',
  sessionIdleMs: duration('SESSION_IDLE_MS', PANEL_SESSION_IDLE_MS),
  sessionAdminIdleMs: duration('SESSION_ADMIN_IDLE_MS', PANEL_SESSION_IDLE_MS),
  sessionAdminAbsoluteMs: duration('SESSION_ADMIN_ABSOLUTE_MS', 8 * 3600_000),
  sessionAbsoluteMs: duration('SESSION_ABSOLUTE_MS', 12 * 3600_000),
  db: {
    ...databaseConnection(process.env),
    name: process.env.DB_NAME ?? '',
    user: process.env.DB_USER ?? '',
    password: process.env.DB_PASSWORD || process.env.DB_PASS || '',
  },
  // Envio de e-mail (recuperação de senha). Sem SMTP_HOST e SMTP_FROM o
  // envio fica desligado: o pedido é aceito, mas nenhum e-mail sai.
  smtp: {
    host: (process.env.SMTP_HOST ?? '').trim(),
    port: Number(process.env.SMTP_PORT || 465),
    // 465 usa TLS direto; 587 usa STARTTLS (SMTP_SECURE=false).
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE === 'true' || process.env.SMTP_SECURE === '1'
      : Number(process.env.SMTP_PORT || 465) === 465,
    user: process.env.SMTP_USER ?? '',
    password: process.env.SMTP_PASSWORD ?? '',
    from: (process.env.SMTP_FROM ?? '').trim(),
  },
  whatsapp: {
    defaultCountry: process.env.WA_DEFAULT_COUNTRY ?? '55',
    sessionApiUrl: (process.env.WHATSAPP_API_URL ?? '').replace(/\/$/, ''),
    sessionApiToken: process.env.WHATSAPP_API_TOKEN ?? '',
    sessionNameDefault: process.env.WA_SESSION_NAME_DEFAULT || 'default',
    sessionSendTextPath:
      process.env.WA_SESSION_SEND_TEXT_PATH ?? '/api/messages/send',
    sessionSendPixPath:
      process.env.WA_SESSION_SEND_PIX_PATH ?? '/api/messages/send/pix',
    sessionSendMediaPath:
      process.env.WA_SESSION_SEND_MEDIA_PATH ?? '/api/messages/send/media',
    sessionSendAudioPath:
      process.env.WA_SESSION_SEND_AUDIO_PATH ??
      '/api/messages/send/audio-forward',
    sessionSendStickerPath:
      process.env.WA_SESSION_SEND_STICKER_PATH ?? '/api/messages/send/sticker',
    sessionStatusPath:
      process.env.WA_SESSION_STATUS_PATH ?? '/session/status/{session}',
    sessionQrPath: process.env.WA_SESSION_QR_PATH ?? '/session/qr/{session}',
    sessionStartPath:
      process.env.WA_SESSION_START_PATH ?? '/session/start/{session}',
    sessionRestartPath:
      process.env.WA_SESSION_RESTART_PATH ?? '/session/restart/{session}',
    sessionLogoutPath:
      process.env.WA_SESSION_LOGOUT_PATH ?? '/session/logout/{session}',
    sessionPairPath:
      process.env.WA_SESSION_PAIR_PATH ?? '/session/pair/{session}',
    sessionCallsBlockPath:
      process.env.WA_SESSION_CALLS_BLOCK_PATH ??
      '/session/calls-block/{session}',
    // Intervalo (em segundos) entre cada envio automático, para evitar rajada.
    sendMinDelaySec: Number(process.env.WA_SEND_MIN_DELAY ?? 3),
    sendMaxDelaySec: Number(process.env.WA_SEND_MAX_DELAY ?? 7),
  },
  // PWA / Push notifications.
  // VAPID keys identificam o servidor que envia push. Geradas uma vez via:
  // node -e "console.log(require('web-push').generateVAPIDKeys())"
  // Sem elas o /push fica desligado (não dá erro, só não manda).
  push: {
    publicKey: process.env.PUSH_PUBLIC_KEY ?? '',
    privateKey: process.env.PUSH_PRIVATE_KEY ?? '',
    // Aceita só o e-mail; o push exige o prefixo mailto:.
    subject: pushContact(process.env.PUSH_CONTACT_EMAIL),
  },
};
