// Envia erros de JavaScript da tela para /api/erros ("Erros do sistema" no
// painel do admin). No máximo alguns por página aberta, sem repetir o mesmo,
// e sem a parte da URL depois de "?" (filtros e códigos ficam de fora).
const MAX_PER_PAGE = 5;
const sent = new Set<string>();

function text(value: unknown, max: number) {
  return String(value ?? '').slice(0, max);
}

// Depois de um deploy, uma aba aberta ainda pede os arquivos da versão antiga,
// que não existem mais ("ChunkLoadError"). Recarregar uma vez traz a versão
// nova. Se falhar de novo logo em seguida, o problema é outro: aí registra.
const RELOAD_KEY = 'gestor:recarregou-versao';
const RELOAD_WINDOW_MS = 60_000;
const staleChunk =
  /ChunkLoadError|Loading (?:CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

export function isStaleChunkError(error: unknown) {
  const err = error as { name?: unknown; message?: unknown } | null;
  return staleChunk.test(`${err?.name ?? ''}: ${err?.message ?? String(error ?? '')}`);
}

export function reloadForNewVersion(error: unknown) {
  if (typeof window === 'undefined' || !isStaleChunkError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY));
    if (last && Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Sem sessionStorage não dá para evitar recarregar em loop.
    return false;
  }
  location.reload();
  return true;
}

export function reportBrowserError(error: unknown, context = '') {
  if (typeof window === 'undefined') return;
  if (reloadForNewVersion(error)) return;
  const err = error instanceof Error ? error : null;
  const message = text(
    (context ? `${context}: ` : '') +
      (err ? `${err.name}: ${err.message}` : String(error ?? 'Erro desconhecido')),
    500,
  );
  // Extensões do navegador e scripts de terceiros não são erros do site.
  const stack = text(err?.stack, 4000);
  if (/chrome-extension:|moz-extension:|safari-extension:/.test(stack)) return;
  const key = `${message}\n${stack.split('\n')[1] ?? ''}`;
  if (sent.has(key) || sent.size >= MAX_PER_PAGE) return;
  sent.add(key);
  void fetch('/api/erros', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    keepalive: true,
    body: JSON.stringify({ message, stack, path: location.pathname }),
  }).catch(() => {
    /* Sem conexão: não há onde registrar. */
  });
}

export function installErrorReporter() {
  const controller = new AbortController();
  window.addEventListener(
    'error',
    (event) => {
      // Falha ao carregar imagem/script chega sem "error"; só o código importa.
      if (!event.error && !event.message) return;
      // "Script error." sem detalhes vem de outro domínio: não há o que ver.
      if (!event.error && /^Script error\.?$/.test(event.message)) return;
      reportBrowserError(event.error ?? event.message);
    },
    { signal: controller.signal },
  );
  window.addEventListener(
    'unhandledrejection',
    (event) => {
      // Navegação cancelada e pedidos abortados são normais.
      if ((event.reason as Error)?.name === 'AbortError') return;
      reportBrowserError(event.reason, 'Promessa rejeitada');
    },
    { signal: controller.signal },
  );
  return () => controller.abort();
}
