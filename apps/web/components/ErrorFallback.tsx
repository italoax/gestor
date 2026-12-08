'use client';
import { useEffect } from 'react';
import { reportBrowserError } from '../lib/browser/errorReporter.ts';

// Tela mostrada quando uma página quebra, no lugar da página padrão do Next.
export function ErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  useEffect(() => {
    reportBrowserError(error, 'Tela quebrou');
  }, [error]);
  return (
    <main className="container" style={{ padding: '48px 16px', textAlign: 'center' }}>
      <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Algo deu errado nesta tela</h1>
      <p className="muted" style={{ margin: '0 0 20px' }}>
        O erro foi registrado. Tente de novo; se continuar, recarregue a página.
      </p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        {reset && (
          <button className="btn btn-primary" type="button" onClick={() => reset()}>
            Tentar de novo
          </button>
        )}
        <button className="btn btn-muted" type="button" onClick={() => location.reload()}>
          Recarregar a página
        </button>
      </div>
    </main>
  );
}
