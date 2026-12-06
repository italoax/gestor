'use client';

export function DocumentActions() {
  return (
    <div className="lp-doc-actions">
      <button
        type="button"
        className="lp-btn lp-btn-outline"
        onClick={() => window.print()}
      >
        Imprimir ou salvar em PDF
      </button>
    </div>
  );
}
