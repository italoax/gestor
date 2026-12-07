import { devicePagesUpdated, devicePaths } from './publicDevices.ts';
import { publicSiteUrl } from './publicBusiness.ts';

// Páginas públicas indexáveis. Uma página nova entra aqui e passa a constar
// do /sitemap.xml; atualize a data quando o conteúdo mudar de verdade, pois o
// Google ignora datas que mudam sem alteração no texto.
export const publicSitemapPages: { path: string; updated: string }[] = [
  { path: '/', updated: '2026-12-06' },
  { path: '/aparelhos', updated: devicePagesUpdated },
  ...devicePaths.map((path) => ({ path, updated: devicePagesUpdated })),
  { path: '/sobre', updated: '2026-12-06' },
  { path: '/contato', updated: '2026-12-06' },
  { path: '/politica-de-privacidade', updated: '2026-11-12' },
  { path: '/termos-de-uso', updated: '2026-11-07' },
];

export function publicSitemapXml() {
  const urls = publicSitemapPages
    .map(
      ({ path, updated }) =>
        `  <url>\n    <loc>${publicSiteUrl}${path}</loc>\n    <lastmod>${updated}</lastmod>\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
