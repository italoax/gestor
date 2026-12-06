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

// Só claro e escuro; qualquer outro valor salvo (temas antigos) vira escuro.
export function normalizeTheme(value: unknown): Theme {
  return value === 'light' ? 'light' : 'dark';
}

// Esta função é autocontida: a mesma implementação roda antes da primeira
// pintura e nos controles posteriores, sem eval nem dependências do framework.
function bootTheme(
  parse: typeof normalizeTheme,
  browserColors: Record<Theme, string>,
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
  function apply() {
    root.setAttribute('data-theme', theme);
    const path = window.location.pathname;
    if (path !== '/' && !/^\/(area-cliente|pagar|p)(\/|$)/.test(path))
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => meta.setAttribute('content', browserColors[theme]));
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
  apply();
  return window.gestorTheme;
}
const browserColors = { light: '#f7f8fa', dark: '#14161b' };
export function installTheme(): ThemeController {
  return bootTheme(normalizeTheme, browserColors);
}
export const themeBootstrapSource = `(${bootTheme.toString()})(${normalizeTheme.toString()},${JSON.stringify(browserColors)});`;
