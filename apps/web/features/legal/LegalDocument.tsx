import type { ReactNode } from 'react';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { SiteFooter } from '../inicio/SiteFooter.tsx';
import { legalDocuments } from '../../../../src/shared/legalDocuments.ts';
import { supportEmail } from '../../../../src/shared/consumerSupport.ts';
import { DocumentActions } from './DocumentActions.tsx';

export function LegalContact() {
  const phone = (process.env.IX_STREAMING_WHATSAPP ?? '5531982453768').replace(
    /\D/g,
    '',
  );
  return (
    <>
      {/^\d{10,15}$/.test(phone) ? (
        <a href={`https://wa.me/${phone}`}>atendimento pelo WhatsApp</a>
      ) : (
        <a href="/#atendimento">atendimento da IX Streaming</a>
      )}
      {' ou pelo e-mail '}
      <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
    </>
  );
}

export function LegalDocument({
  title,
  introduction,
  version,
  children,
}: {
  title: string;
  introduction: string;
  version: string;
  children: ReactNode;
}) {
  return (
    <>
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/ix-streaming.css')}
      />
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="site-header wrap">
        <a className="brand" href="/" aria-label="IX Streaming, início">
          IX STREAMING
        </a>
        <nav aria-label="Menu principal">
          <a href="/">Voltar ao site</a>
          <a href="/#atendimento">Atendimento</a>
        </nav>
      </header>
      <main id="conteudo" className="wrap legal-document">
        <article aria-labelledby="legal-title">
          <p className="eyebrow">INFORMAÇÕES LEGAIS</p>
          <h1 id="legal-title">{title}</h1>
          <p className="legal-updated">
            Versão {version} · Última atualização:{' '}
            <time dateTime={legalDocuments.updatedAt}>
              {legalDocuments.updatedAtLabel}
            </time>
          </p>
          <p className="legal-introduction">{introduction}</p>
          <DocumentActions />
          {children}
        </article>
      </main>
      <SiteFooter year={new Date().getFullYear()} />
    </>
  );
}
