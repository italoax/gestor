import { requireAuth, createAdminAuthorization } from './auth.ts';
import { execute, queryOne, queryRows } from '../db/mysql.ts';
import { recordSecurityEvent } from '../security/runtimeSecurity.ts';
import { createAccountSessionActions } from '../security/accountSessions.ts';
import { requireRecentAuthentication } from './recentAuthentication.ts';
import { invalidarCacheMiddleware } from './invalidarCache.ts';
import {
  loginRateLimit,
  accountRateLimit,
  portalRateLimit,
  aliasRateLimit,
  criarPixRateLimit,
  sensitiveRateLimit,
  adminWriteRateLimit,
  termsAcceptanceRateLimit,
  errorReportRateLimit,
  passwordResetRateLimit,
  loginCodeRateLimit,
} from './rateLimits.ts';
import { installErrorReportRoutes } from '../../modules/monitoring/errorReports.ts';
import { installPasswordResetRoutes } from '../../modules/auth/passwordReset.ts';
import { installCouponRoutes } from '../../modules/growth/cupons.ts';
import { installReportRoutes } from '../../modules/growth/reports.ts';
import { statusUploadMiddleware } from '../../modules/status/statusUpload.ts';
import { isApkDownloadPath } from '../../../../../shared/apkDownloads.ts';
import { env } from '../config/env.ts';
import { acceptWhatsappDeliveryEvents } from '../../modules/whatsapp/messageDeliveryStatus.ts';
import { createAutoReply } from '../../modules/whatsapp/autoReply.ts';
import { installAutoReplyRoutes } from '../../modules/whatsapp/autoReplyRoutes.ts';
import { timingSafeEqual } from 'node:crypto';

function sameSecret(received: string, expected: string) {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

// Somente infraestrutura HTTP. Todas as ações são atendidas pelos controllers Nest.
export function installNativeRouteMiddleware(app) {
  // Contrato: POST JSON { session, key: { id, fromMe: true }, update: { status: 3 } }
  // com Authorization: Bearer <WHATSAPP_API_TOKEN>. Também aceita arrays em data/events.
  const apiDoWhatsapp = (req, res) => {
    const expected = env.whatsapp.sessionApiToken.trim();
    const authorization = String(req.get('authorization') || '');
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || '';
    const received = bearer || String(req.get('token') || '');
    if (!expected) {
      res.status(503).json({ ok: false });
      return false;
    }
    if (!sameSecret(received, expected)) {
      res.status(401).json({ ok: false });
      return false;
    }
    return true;
  };
  // Mensagens de texto recebidas pelo sendwpp: { session, events: [{ id, phone, text }] }.
  const autoReply = createAutoReply();
  app.post('/webhook/whatsapp/incoming', async (req, res, next) => {
    if (!apiDoWhatsapp(req, res)) return;
    try {
      const { processed } = await autoReply(req.body || {});
      res.json({ ok: true, processed });
    } catch (error) {
      next(error);
    }
  });
  app.post('/webhook/whatsapp/delivery', async (req, res, next) => {
    if (!apiDoWhatsapp(req, res)) return;
    try {
      const processed = await acceptWhatsappDeliveryEvents(req.body || {});
      res.json({ ok: true, processed });
    } catch (error) {
      next(error);
    }
  });
  app.use('/api/termos/aceite', termsAcceptanceRateLimit);
  app.use(
    '/admin',
    requireAuth,
    createAdminAuthorization(queryOne, Date.now, recordSecurityEvent),
    adminWriteRateLimit,
  );
  app.get(
    '/admin/security/events',
    requireRecentAuthentication,
    async (_req, res, next) => {
      try {
        const events = await queryRows(
          'SELECT id, created_at AS createdAt, event, severity, user_id AS userId, source_hash AS sourceHash, reason, count_value AS count FROM security_events ORDER BY id DESC LIMIT 100',
        );
        res.set('Cache-Control', 'no-store').json({
          events,
          alerts: events.filter((e) => e.severity === 'alert'),
        });
      } catch (error) {
        next(error);
      }
    },
  );
  installErrorReportRoutes(app, errorReportRateLimit);
  installPasswordResetRoutes(app, passwordResetRateLimit);
  // Cada rota exige login por conta própria (estão antes do bloqueio geral).
  installCouponRoutes(app);
  installReportRoutes(app);
  installAutoReplyRoutes(app);
  const sessionAction = createAccountSessionActions({
    execute,
    audit: recordSecurityEvent,
  });
  app.post(
    '/minha-conta/sessoes/revogar',
    requireAuth,
    accountRateLimit,
    sessionAction,
  );
  app.post(
    ['/minha-conta/pix', '/integracao-pagamento'],
    requireAuth,
    sensitiveRateLimit,
    requireRecentAuthentication,
  );
  app.post('/acessos-clientes', requireAuth, sensitiveRateLimit);
  app.get(
    '/minha-conta/backup',
    requireAuth,
    sensitiveRateLimit,
    requireRecentAuthentication,
  );
  app.use(['/pagar', '/p'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });
  app.get('/r/:alias', aliasRateLimit);
  app.post('/pagar/:token/criar', criarPixRateLimit);
  app.use(['/area-cliente', '/acessos-clientes'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });
  app.post(
    ['/login', '/login/segundo-fator', '/login/codigo/verificar'],
    loginRateLimit,
  );
  app.post('/login/codigo', loginCodeRateLimit);
  app.post('/api/account/two-factor/:action', requireAuth, accountRateLimit);
  app.post('/api/session/confirm', requireAuth, accountRateLimit);
  app.get('/area-cliente/login', portalRateLimit);
  app.post('/area-cliente/login', portalRateLimit);
  app.post('/minha-conta', requireAuth, accountRateLimit);
  app.post('/status', requireAuth, statusUploadMiddleware);
  app.use((req, res, next) => {
    const path = req.path.toLowerCase().replace(/\/$/, '') || '/';
    const read = ['GET', 'HEAD'].includes(req.method);
    const write = req.method === 'POST';
    const publicRead =
      read &&
      (isApkDownloadPath(path) || [
        '/',
        '/ix-streaming',
        '/login',
        '/register',
        '/api/termos/aceite',
        '/area-cliente/login',
        '/area-cliente',
        '/area-cliente/sessao',
        '/area-cliente/renovacoes',
      ].includes(path) ||
        /^\/(?:r\/[^/]+|(?:pagar|p)\/[^/]+|pagar\/[^/]+\/status\/[^/]+)$/.test(
          path,
        ));
    const publicWrite =
      write &&
      ([
        '/login',
        '/login/segundo-fator',
        '/login/codigo',
        '/login/codigo/verificar',
        '/login/cancelar',
        '/register',
        '/api/termos/aceite',
        '/api/erros',
        '/logout',
        '/area-cliente/login',
        '/area-cliente/sair',
        '/area-cliente/renovar',
      ].includes(path) ||
        /^\/(?:pagar\/[^/]+\/criar|webhook\/(?:mercadopago|asaas|openpix|pagbank|pagarme|whatsapp\/delivery))$/.test(
          path,
        ));
    return publicRead || publicWrite ? next() : requireAuth(req, res, next);
  });
  app.use(invalidarCacheMiddleware);
}
