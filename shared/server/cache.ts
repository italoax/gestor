// Política para páginas, APIs e arquivos com URLs estáveis.
export const noStoreHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store',
  'Surrogate-Control': 'no-store',
  Pragma: 'no-cache',
  Expires: '0',
};

export const publicAssetCacheHeaders = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'CDN-Cache-Control': 'public, max-age=31536000',
  'Cloudflare-CDN-Cache-Control': 'public, max-age=31536000',
  'Surrogate-Control': 'max-age=31536000',
};

export function isVersionedPublicAsset(
  pathname: string,
  search: URLSearchParams,
) {
  return (
    (/^\/(?:assets|icons)\/[\w/.-]+\.(?:css|js|png|jpe?g|gif|svg|webp|ico|woff2?)$/i.test(
      pathname,
    ) ||
      /^\/(?:favicon\.(?:svg|ico)|apple-touch-icon\.png)$/.test(pathname)) &&
    !pathname
      .split('/')
      .some((part) => part.startsWith('.') || part === '..') &&
    /^[a-zA-Z0-9_-]{8,80}$/.test(search.get('v') || '')
  );
}
