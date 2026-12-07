import type { ReactNode } from 'react';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { SiteBrand } from './SiteBrand.tsx';
import { SiteFooter } from './SiteFooter.tsx';

// Estrutura das páginas públicas internas (contato, sobre e documentos
// legais): mesma abertura roxa, conteúdo claro e rodapé da página inicial.
export function PublicPage({
  kicker,
  title,
  titleId,
  lead,
  children,
}: {
  kicker: string;
  title: string;
  titleId?: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="lp">
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/ix-streaming.css')}
      />
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/landing.css')} />
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <section className="lp-hero lp-hero-page">
        <header className="wrap lp-header">
          <SiteBrand />
          <nav className="lp-nav" aria-label="Menu principal">
            <a href="/">Início</a>
            <a href="/#planos">Planos</a>
            <a href="/aparelhos">Aparelhos</a>
            <a href="/contato">Contato</a>
            <a href="/#atendimento">Atendimento</a>
          </nav>
        </header>
        <div className="wrap lp-page-head">
          <p className="lp-page-kicker">{kicker}</p>
          <h1 id={titleId}>{title}</h1>
          {lead && <div className="lp-page-lead">{lead}</div>}
        </div>
      </section>
      <main id="conteudo" className="wrap lp-doc">
        {children}
      </main>
      <div className="lp-footer">
        <SiteFooter year={new Date().getFullYear()} />
      </div>
    </div>
  );
}
