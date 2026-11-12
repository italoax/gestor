'use client';
import { useEffect, useState } from 'react';
import { PanelNotice } from '../ui/PanelNotice.tsx';
export function PanelControllers({ revision }: { revision?: any }) {
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let effectsIdle: number | undefined;
    let effectsTimer: number | undefined;
    let disposePanel: (() => void) | undefined;
    let disposeEffects: (() => void) | undefined;
    const loadEffects = () => {
      if (!cancelled)
        void import('../../lib/browser/visual-effects.ts')
          .then(({ initVisualEffects }) => {
            if (!cancelled) disposeEffects = initVisualEffects();
          })
          .catch(() => {});
    };
    async function initialize() {
      const { initPanelRuntime } = await import(
        '../../lib/browser/panel-runtime.ts'
      );
      if (cancelled) return;
      disposePanel = initPanelRuntime();
      setError('');
      if (typeof window.requestIdleCallback === 'function')
        effectsIdle = window.requestIdleCallback(loadEffects, {
          timeout: 2000,
        });
      else effectsTimer = window.setTimeout(loadEffects, 0);
    }
    initialize().catch((error) => {
      if (!cancelled) {
        console.error('Falha ao inicializar controles do painel.', error);
        setError('Não foi possível carregar os controles do formulário. Recarregue a página.');
      }
    });
    return () => {
      cancelled = true;
      if (effectsIdle !== undefined) window.cancelIdleCallback(effectsIdle);
      window.clearTimeout(effectsTimer);
      disposeEffects?.();
      disposePanel?.();
    };
  }, [revision]);
  return error ? (
    <PanelNotice inline error>
      {error}
      <button
        className="btn btn-muted"
        type="button"
        onClick={() => location.reload()}
      >
        Recarregar página
      </button>
    </PanelNotice>
  ) : null;
}
