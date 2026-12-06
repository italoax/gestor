import { csrfMiddleware } from './csrf.ts';
import {
  safeReturnPath,
  sessionBootstrapPath,
  needsFrontendSession,
} from '../../../../../shared/pageRoutes.ts';

// Estabelece o cookie no navegador, antes da leitura SSR. O fetch do servidor
// Next não pode entregar um Set-Cookie do Express ao navegador por si só.
export function prepareFrontendSession(req, res, next) {
  const bootstrap = [
    '/__frontend/session',
    '/area-cliente/__frontend/session',
  ].includes(req.path);
  if (bootstrap && req.method === 'GET') {
    return csrfMiddleware(req, res, () => {
      res.redirect(303, safeReturnPath(req.query.return));
    });
  }
  if (
    req.method === 'GET' &&
    req.get('x-gestor-page') === '1' &&
    needsFrontendSession(req.path) &&
    !req.session.csrfToken
  ) {
    return res.redirect(
      303,
      `${sessionBootstrapPath(req.path)}?return=${encodeURIComponent(req.originalUrl)}`,
    );
  }
  next();
}
