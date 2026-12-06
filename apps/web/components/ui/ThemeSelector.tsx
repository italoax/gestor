'use client';
import { useEffect } from 'react';
import { Icon } from './primitives.tsx';
import { installTheme } from '../../../../shared/theme.ts';

// Um clique alterna entre claro e escuro. O ícone mostra para onde vai:
// sol no tema escuro, lua no claro (o CSS escolhe antes da hidratação).
export function ThemeSelector() {
  useEffect(() => {
    installTheme().refresh();
  }, []);
  return (
    <button
      type="button"
      className="theme-selector topbar-icon"
      title="Alternar tema claro/escuro"
      aria-label="Alternar tema claro/escuro"
      onClick={() => {
        const theme = installTheme();
        theme.set(theme.get() === 'light' ? 'dark' : 'light');
      }}
    >
      <span data-theme-icon="dark" aria-hidden="true">
        <Icon name="sun" />
      </span>
      <span data-theme-icon="light" aria-hidden="true">
        <Icon name="moon" />
      </span>
    </button>
  );
}
