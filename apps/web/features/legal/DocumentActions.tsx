'use client';

export function DocumentActions() {
  return (
    <div className="legal-document-actions">
      <button
        type="button"
        className="button button-outline"
        onClick={() => window.print()}
      >
        Imprimir ou salvar em PDF
      </button>
    </div>
  );
}
