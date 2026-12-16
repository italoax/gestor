import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import {
  noStoreHeaders,
  isVersionedPublicAsset,
} from '../../shared/server/cache.ts';
import { contentSecurityPolicy } from '../../shared/server/contentSecurityPolicy.ts';
import { verifiedOrigin } from '../../shared/server/proxyTrust.ts';
import { isPublicInfoPage, routeDestination } from '../../shared/pageRoutes.ts';
import {
  NOT_FOUND_REDIRECT,
  notFoundDocument,
  redirectsNotFound,
} from '../../shared/server/notFoundDocument.ts';

export function proxy(request) {
  const path = request.nextUrl.pathname.replace(/\/$/, '') || '/';
  const accept = request.headers.get('accept') || '';
  if (path === '/' && /(?:^|,)\s*text\/markdown(?:\s*;|\s*,|$)/i.test(accept)) {
    return NextResponse.rewrite(new URL('/agent-content', request.url));
  }
  const origin = verifiedOrigin(request.headers, process.env.SESSION_SECRET);
  const nonce = randomBytes(18).toString('base64');
  const csp = contentSecurityPolicy(
    nonce,
    process.env.NODE_ENV !== 'production',
  );
  const destinationType = routeDestination(
    request.nextUrl,
    request.method,
    request.headers.get('accept') || '',
  );
  // Endereço inexistente aberto no navegador: volta para a página inicial.
  if (destinationType === 'not-found' && redirectsNotFound(request.method))
    return NextResponse.redirect(new URL(NOT_FOUND_REDIRECT, request.url), {
      status: 302,
      headers: noStoreHeaders,
    });
  if (destinationType === 'not-found')
    return new NextResponse(
      request.method === 'HEAD' ? null : notFoundDocument,
      {
        status: 404,
        headers: {
          ...noStoreHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': csp,
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  // Os formulários continuam sendo validados e gravados pelo Express.
  if (destinationType === 'backend') {
    const destination = new URL(
      process.env.NEXT_BACKEND_URL || 'http://127.0.0.1:3001',
    );
    destination.pathname = request.nextUrl.pathname;
    destination.search = request.nextUrl.search;
    const headers = new Headers(request.headers);
    headers.delete('x-forwarded-for');
    headers.delete('x-forwarded-proto');
    if (origin) {
      headers.set('x-forwarded-for', origin.ip);
      headers.set('x-forwarded-proto', origin.protocol);
    }
    headers.delete('x-gestor-origin-signature');
    headers.delete('x-gestor-page');
    headers.delete('x-gestor-page-url');
    headers.set(
      'x-forwarded-proto',
      origin?.protocol ||
        new URL(process.env.APP_URL || request.url).protocol.slice(0, -1),
    );
    return NextResponse.rewrite(destination, {
      request: { headers },
      ...(isVersionedPublicAsset(
        request.nextUrl.pathname,
        request.nextUrl.searchParams,
      )
        ? {}
        : { headers: noStoreHeaders }),
    });
  }
  const headers = new Headers(request.headers);
  headers.delete('x-forwarded-for');
  if (origin) headers.set('x-forwarded-for', origin.ip);
  headers.set(
    'x-forwarded-proto',
    origin?.protocol ||
      new URL(process.env.APP_URL || request.url).protocol.slice(0, -1),
  );
  headers.delete('x-gestor-origin-signature');
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  headers.delete('x-gestor-page');
  headers.set(
    'x-gestor-page-url',
    request.nextUrl.pathname + request.nextUrl.search,
  );
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  for (const [key, value] of Object.entries(noStoreHeaders))
    response.headers.set(key, value);
  if (request.nextUrl.pathname !== '/' && !isPublicInfoPage(path))
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (path === '/' || isPublicInfoPage(path)) {
    response.headers.set('Vary', 'Accept');
  }
  if (/^\/(area-cliente|pagar|p)(\/|$)/.test(request.nextUrl.pathname))
    response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
export const config = { matcher: ['/((?!_next/).*)'] };
