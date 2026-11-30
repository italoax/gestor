'use client';
import { useEffect, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';

export function LandingControllers() {
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let disposeTerms: (() => void) | undefined;
    let disposeEffects: (() => void) | undefined;
    let disposeWebMCP: (() => void) | undefined;
    document.body.className = 'site-effects';
    void import('./termsAcceptance.ts')
      .then(({ initTermsAcceptance }) => {
        if (!cancelled) disposeTerms = initTermsAcceptance();
      })
      .catch(() => { if (!cancelled) setError(true); });
    void import('../../lib/browser/visual-effects.ts')
      .then(({ initVisualEffects }) => {
        if (!cancelled) disposeEffects = initVisualEffects();
      })
      .catch(() => {});
    void import('./webmcp.ts')
      .then(({ registerSiteInformationTool }) => {
        if (!cancelled) disposeWebMCP = registerSiteInformationTool();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      disposeTerms?.();
      disposeEffects?.();
      disposeWebMCP?.();
    };
  }, []);
  return error ? <PanelNotice inline error text="Não foi possível carregar suas preferências. Recarregue a página para tentar novamente." /> : null;
}
