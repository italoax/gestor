import express from 'express';
import flash from 'connect-flash';
import { env } from './core/config/env.ts';
import { configureHttp } from './core/config/http.ts';
import { publicRoot } from '../../../shared/server/paths.ts';
import { exposeLocals } from './core/middleware/auth.ts';
import { installAssets } from './core/middleware/assets.ts';
import { csrfMiddleware } from './core/middleware/csrf.ts';
import { createErrorHandler } from './core/middleware/errorHandler.ts';
import { createSessionMiddleware } from './core/middleware/sessions.ts';
import { prepareFrontendSession } from './core/middleware/frontendPages.ts';
import { installNativeRouteMiddleware } from './core/middleware/nativeRoutes.ts';
import { exposeFrontendAction } from './core/middleware/frontendActions.ts';
import { createSessionSecurity } from './core/middleware/sessionSecurity.ts';
import { queryOne } from './core/db/mysql.ts';
import { recordSecurityEvent } from './core/security/runtimeSecurity.ts';
import { runtimeStorage } from './core/runtime/runtimeStorage.ts';
import { isApkDownloadPath } from '../../../shared/apkDownloads.ts';
import { isCampaignMediaPath } from '../../../shared/campaignMedia.ts';

// Monta o aplicativo sem abrir a porta HTTP nem iniciar automações.
// O Nest controla a inicialização e o encerramento do processo.
export function createApplication({
  runtimeEnv = env,
  sessionStoreFactory,
  nativeRouteMiddleware = installNativeRouteMiddleware,
  sessionUserLookup = queryOne,
}: Record<string, any> = {}) {
  const app = express();
  const development = runtimeEnv.nodeEnv === 'development';

  configureHttp(app, runtimeEnv);
  installAssets(app, publicRoot, {
    development,
    uploadsRoot: runtimeStorage().uploads,
  });

  const routes = express.Router();

  routes.use(createSessionMiddleware(runtimeEnv, sessionStoreFactory));
  routes.use(
    createSessionSecurity(
      runtimeEnv,
      sessionUserLookup,
      Date.now,
      recordSecurityEvent,
    ),
  );
  routes.use(prepareFrontendSession);
  routes.use(flash());
  routes.use(exposeFrontendAction);
  // CSRF pode renderizar uma página de erro; seus locals já precisam existir.
  routes.use(exposeLocals);
  routes.use(csrfMiddleware);

  nativeRouteMiddleware(routes);
  routes.use(createErrorHandler(runtimeEnv.nodeEnv));
  app.use((req, res, next) => {
    // Saúde, APKs públicos e anexos de envios não dependem de sessão. Um cookie do painel não
    // deve fazer o download aguardar o armazenamento ou a validação do login.
    if (
      ['GET', 'HEAD'].includes(req.method) &&
      (/^\/healthz\/?$/i.test(req.path) ||
        isApkDownloadPath(req.path) ||
        isCampaignMediaPath(req.path))
    )
      return next();
    return routes(req, res, next);
  });

  return { app };
}
