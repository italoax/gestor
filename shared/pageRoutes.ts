// Apenas páginas: APIs, ações, downloads e arquivos continuam no Express.
import { isApkDownloadPath } from './apkDownloads.ts';
import { devicePaths } from './publicDevices.ts';
const legalPages = ['/politica-de-privacidade', '/termos-de-uso'];
export const publicInfoPages = [
  '/sobre',
  '/contato',
  '/aparelhos',
  ...devicePaths,
  ...legalPages,
];
const pages = new Set([
  '/',
  ...publicInfoPages,
  '/login',
  '/login/redefinir',
  '/register',
  '/dashboard',
  '/clientes',
  '/clientes-em-teste',
  '/acessos-clientes',
  '/planos',
  '/servidores',
  '/aplicativos',
  '/dispositivos',
  '/status',
  '/mensagens',
  '/automacao',
  '/avisos',
  '/transacoes',
  '/relatorios',
  '/cupons',
  '/respostas-automaticas',
  '/whatsapp',
  '/integracao-pagamento',
  '/minha-conta',
  // Só para administradores: a trava de /admin fica no backend.
  '/admin/erros',
  '/area-cliente',
  '/area-cliente/login',
]);

export function isPublicInfoPage(pathname: string) {
  return publicInfoPages.includes(pathname.replace(/\/$/, ''));
}

export function isSitePage(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return pages.has(path) || /^\/(pagar|p|em-breve)\/[^/]+\/?$/.test(path);
}

export function isPanelPage(pathname: string) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return (
    (pages.has(path) &&
      !isPublicInfoPage(path) &&
      !['/', '/login', '/login/redefinir', '/register'].includes(path) &&
      !path.startsWith('/area-cliente')) ||
    /^\/em-breve\/[^/]+$/.test(path)
  );
}

export function isUnknownPageNavigation(
  pathname: string,
  method: string,
  accept = '',
) {
  if (
    !['GET', 'HEAD'].includes(method) ||
    !accept.includes('text/html') ||
    accept.includes('application/json') ||
    isSitePage(pathname)
  )
    return false;
  // Arquivos, APIs e downloads têm respostas próprias, mesmo no navegador.
  if (
    /^\/(?:api|assets|uploads|_next|push|webhook|__[^/]*)(?:\/|$)/.test(
      pathname,
    ) ||
    /\.[^/]+$/.test(pathname) ||
    /^\/(?:healthz|notificacoes)\/?$/.test(pathname) ||
    /^\/r\/[^/]+\/?$/.test(pathname) ||
    isApkDownloadPath(pathname) ||
    /^\/clientes\/(?:[^/]+\/(?:planos-renovacao|link-pagamento|historico)|preferencias\/mensagem-pagamento)\/?$/.test(
      pathname,
    ) ||
    /^\/(?:whatsapp\/status|status\/(?:historico|[^/]+\/imagem)|minha-conta\/backup|automacao\/clientes|automacao\/regra\/[^/]+\/recebedores|pagar\/[^/]+\/status\/[^/]+|area-cliente\/(?:__frontend\/session|sessao|renovacoes))\/?$/.test(
      pathname,
    )
  )
    return false;
  return true;
}

export function routeDestination(url: URL, method = 'GET', accept = '') {
  if (url.pathname.startsWith('/_next/')) return 'next';
  if (isUnknownPageNavigation(url.pathname, method, accept)) return 'not-found';
  if (
    !isSitePage(url.pathname) ||
    // Cadastro público é apenas um redirecionamento do backend para o login.
    url.pathname.replace(/\/$/, '') === '/register' ||
    accept.includes('application/json') ||
    !['GET', 'HEAD'].includes(method) ||
    (url.pathname === '/login' && url.searchParams.has('session_check')) ||
    (url.pathname === '/area-cliente/login' && url.searchParams.has('acesso'))
  )
    return 'backend';
  return 'next';
}

export function sessionBootstrapPath(pathname) {
  return pathname === '/area-cliente' || pathname.startsWith('/area-cliente/')
    ? '/area-cliente/__frontend/session'
    : '/__frontend/session';
}

export function needsFrontendSession(pathname) {
  // Páginas informativas e PIX público não dependem de cookies: clientes que
  // bloqueiam cookies precisam conseguir abrir essas páginas normalmente.
  return (
    isSitePage(pathname) &&
    pathname !== '/' &&
    !isPublicInfoPage(pathname) &&
    !/^\/(pagar|p)\//.test(pathname)
  );
}

export function safeReturnPath(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\r\n]/.test(value)
  )
    return '/login';
  try {
    const url = new URL(value, 'http://gestor.local');
    return url.origin === 'http://gestor.local' && isSitePage(url.pathname)
      ? url.pathname + url.search
      : '/login';
  } catch {
    return '/login';
  }
}
