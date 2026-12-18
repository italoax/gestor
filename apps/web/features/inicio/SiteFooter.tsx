import { SupplierDetails } from '../legal/SupplierDetails.tsx';

export function SiteFooter({
  year,
  acceptanceControl = false,
}: {
  year: number;
  acceptanceControl?: boolean;
}) {
  return (
    <footer className="wrap site-footer">
      <p>© 2025–{year} IXTV Streaming</p>
      <nav className="site-legal-links" aria-label="Informações legais">
        <a href="/politica-de-privacidade">Política de Privacidade</a>
        <a href="/termos-de-uso">Termos de Uso</a>
        <a href="/#atendimento">Atendimento e cancelamento</a>
        {acceptanceControl && (
          <button type="button" data-open-terms>
            Rever aceite do site
          </button>
        )}
        <a href="/aparelhos">Aparelhos compatíveis</a>
        <a href="/sobre">Sobre</a>
        <a href="/contato">Contato</a>
      </nav>
      <SupplierDetails />
    </footer>
  );
}
