import type { Response } from 'express';
import { nativePageData } from './frontendPageData.ts';

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g,
  (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

// O Next renderiza as telas. O backend entrega somente os campos selecionados
// do contrato, redireciona acessos diretos e atende erros sem um segundo frontend.
export function sendPage(response: Response, view: string, data: Record<string, any> = {}) {
  const request = response.req;
  const message = data.erro || data.motivo || (Array.isArray(data.error) ? data.error[0] : data.error?.message)
    || 'Não foi possível concluir a solicitação. Recarregue a página e tente novamente.';
  response.set('Cache-Control', 'private, no-store');
  if (request.method === 'POST' && request.get('x-gestor-action') === '1') {
    return response.status(response.statusCode >= 400 ? response.statusCode : 422)
      .json({ ok: false, error: message });
  }

  const model = nativePageData(view, response.locals, data);
  if (!model && view !== 'pages/error') throw new Error(`Page contract unavailable: ${view}.`);
  const wantsJson = request.get('x-gestor-page') === '1' || request.get('accept')?.includes('application/json');
  if (wantsJson) return response.json(model || { ok: false, error: message });

  if (model && response.statusCode < 400 && ['GET', 'HEAD'].includes(request.method)) {
    // Copie apenas caminho e query: a origem vem da configuração do servidor.
    const target = new URL(request.originalUrl, 'http://gestor.local');
    const frontend = new URL(response.app.locals.frontendUrl);
    frontend.pathname = target.pathname;
    frontend.search = target.search;
    frontend.hash = '';
    return response.redirect(303, frontend.href);
  }

  const title = data.title || 'Solicitação não concluída';
  const retryPath = request.path.startsWith('/area-cliente') ? '/area-cliente/login'
    : request.path.startsWith('/pagar/') ? request.path.replace(/\/criar\/?$/, '') : '/login';
  const stylesheet = response.locals.assetUrl?.('/assets/css/style.css') || '/assets/css/style.min.css';
  return response.type('html').send(`<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${escapeHtml(title)} | Gestor IXTV</title>
<link rel="stylesheet" href="${escapeHtml(stylesheet)}"></head><body>
<main class="container"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>
<a class="btn btn-primary" href="${escapeHtml(retryPath)}">Voltar</a></main></body></html>`);
}
