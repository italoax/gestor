import { publicInfoPages } from './pageRoutes.ts';

export type Theme = 'light' | 'dark';
export interface ThemeController {
  get(): Theme;
  set(value: unknown): void;
  refresh(): void;
}
declare global {
  interface Window {
    gestorTheme?: ThemeController;
  }
}

// Só claro e escuro; o claro (branco com roxo escuro, como o site) é o padrão.
export function normalizeTheme(value: unknown): Theme {
  return value === 'dark' ? 'dark' : 'light';
}

// Esta função é autocontida: a mesma implementação roda antes da primeira
// pintura e nos controles posteriores, sem eval nem dependências do framework.
function bootTheme(
  parse: typeof normalizeTheme,
  browserColors: Record<Theme, string>,
  ownColorPages: string[],
) {
  if (window.gestorTheme) return window.gestorTheme;
  const root = document.documentElement;
  const key = 'gestor-theme';
  let theme = parse(null);
  try {
    theme = parse(localStorage.getItem(key));
  } catch {
    /* Tema em memória. */
  }
  function paintBrowser() {
    // Site público, área do cliente e pagamento definem a própria cor.
    const path = window.location.pathname.replace(/(.)\/$/, '$1');
    if (
      !ownColorPages.includes(path) &&
      !/^\/(area-cliente|pagar|p)(\/|$)/.test(path)
    )
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => {
          // Só grava quando muda: o observador abaixo reage a cada gravação.
          if (meta.getAttribute('content') !== browserColors[theme])
            meta.setAttribute('content', browserColors[theme]);
        });
  }
  function apply() {
    root.setAttribute('data-theme', theme);
    paintBrowser();
  }
  window.gestorTheme = {
    get() {
      return theme;
    },
    set(value) {
      const next = parse(value);
      if (theme === next) return;
      theme = next;
      try {
        localStorage.setItem(key, theme);
      } catch {
        /* Não impede a troca. */
      }
      apply();
    },
    refresh: apply,
  };
  // Mantém as abas abertas no mesmo tema.
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) {
      theme = parse(event.newValue);
      apply();
    }
  });
  window.addEventListener('pageshow', apply);
  document.addEventListener('DOMContentLoaded', apply, { once: true });
  document.addEventListener('gestor:navigated', apply);
  // Ao trocar de tela, o Next recria a meta com a cor do tema claro depois da
  // navegação; no iPhone a barra do navegador ficava branca no tema escuro.
  new MutationObserver(paintBrowser).observe(document.head, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['content'],
  });
  apply();
  return window.gestorTheme;
}
const browserColors = { light: '#ffffff', dark: '#191427' };
// Site público e login (sempre escuro) mantêm a cor definida pela página.
const ownColorPages = ['/', ...publicInfoPages, '/login', '/login/redefinir'];
export function installTheme(): ThemeController {
  return bootTheme(normalizeTheme, browserColors, ownColorPages);
}
export const themeBootstrapSource = `(${bootTheme.toString()})(${normalizeTheme.toString()},${JSON.stringify(browserColors)},${JSON.stringify(ownColorPages)});`;
