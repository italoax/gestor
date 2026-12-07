import { readFileSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { projectRoot } from '../../../../../shared/server/paths.ts';
import { createAssetVersions } from '../web/assetVersions.ts';
import { publicSitemapXml } from '../../../../../shared/publicSitemap.ts';
import {
  noStoreHeaders,
  publicAssetCacheHeaders,
  isVersionedPublicAsset,
} from '../../../../../shared/server/cache.ts';

export function installAssets(
  app,
  publicRoot,
  { development = false, uploadsRoot }: Record<string, any> = {},
) {
  let release = '';
  if (!development)
    try {
      release = readFileSync(
        path.join(projectRoot, 'apps/web/.next/BUILD_ID'),
        'utf8',
      ).trim();
    } catch {
      /* Sem build do Next, o worker muda só com os arquivos públicos. */
    }
  let assets = createAssetVersions(publicRoot, {
    minifyStyles: !development,
    release,
  });
  app.locals.assetUrl = (url) => assets.assetUrl(url);
  app.locals.serviceWorkerUrl = () => '/__pwa/worker?v=' + assets.cacheName;
  if (!development) {
    // A pasta de assets publica apenas os artefatos destinados ao navegador.
    app.use('/assets', (req, res, next) => {
      let pathname: string;
      try {
        pathname = decodeURIComponent(req.path).replace(/\\/g, '/');
      } catch {
        res.set(noStoreHeaders).sendStatus(404);
        return;
      }
      if (
        /\.(?:map|[cm]?tsx?)$/i.test(pathname) ||
        pathname.split('/').some((segment) => segment.startsWith('.'))
      ) {
        res.set(noStoreHeaders).sendStatus(404);
        return;
      }
      next();
    });
  }
  if (development) {
    app.use((req, _res, next) => {
      if (req.method === 'GET' && !/^\/(assets|icons|uploads)\//.test(req.path))
        assets = createAssetVersions(publicRoot);
      next();
    });
  }
  // Essas rotas precedem express.static para servir versões sincronizadas.
  // O caminho sem extensão também passa pelo Node quando a hospedagem serve
  // arquivos estáticos diretamente, preservando a configuração do worker.
  app.get(['/sw.js', '/__pwa/worker'], (_req, res) => {
    res
      .type('js')
      .set(noStoreHeaders)
      .set('Service-Worker-Allowed', '/')
      .send(assets.workerSource);
  });
  app.get(['/manifest.json', '/__pwa/manifest'], (_req, res) => {
    res
      .type('application/manifest+json')
      .set(noStoreHeaders)
      .send(assets.manifestSource);
  });
  // Gerado a partir da lista de páginas públicas: páginas novas entram sozinhas.
  app.get('/sitemap.xml', (_req, res) => {
    res.type('application/xml').send(publicSitemapXml());
  });
  if (uploadsRoot) {
    app.use(
      '/uploads',
      express.static(uploadsRoot, {
        dotfiles: 'ignore',
        index: false,
        redirect: false,
        etag: false,
        lastModified: false,
        setHeaders(res) {
          for (const [key, value] of Object.entries(noStoreHeaders))
            res.setHeader(key, value);
        },
      }),
      (_req, res) => res.set(noStoreHeaders).sendStatus(404),
    );
  }
  // Arquivos públicos com versão podem ser reutilizados pelo navegador e CDN.
  app.use(
    express.static(publicRoot, {
      dotfiles: 'ignore',
      etag: false,
      lastModified: false,
      setHeaders(res) {
        const url = new URL(res.req.originalUrl, 'http://gestor.local');
        if (
          !development &&
          isVersionedPublicAsset(url.pathname, url.searchParams)
        ) {
          res.removeHeader('Pragma');
          res.removeHeader('Expires');
          for (const [key, value] of Object.entries(publicAssetCacheHeaders))
            res.setHeader(key, value);
          return;
        }
        for (const [key, value] of Object.entries(noStoreHeaders))
          res.setHeader(key, value);
      },
    }),
  );
}
