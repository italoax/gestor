import type { ReactNode } from 'react';
import { PublicPage } from '../inicio/PublicPage.tsx';
import { legalDocuments } from '../../../../shared/legalDocuments.ts';
import { supportEmail } from '../../../../shared/consumerSupport.ts';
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
        <a href="/#atendimento">atendimento da IXTV Streaming</a>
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
    <PublicPage
      kicker="Informações legais"
      title={title}
      titleId="legal-title"
      lead={
        <p>
          Versão {version} · Última atualização:{' '}
          <time dateTime={legalDocuments.updatedAt}>
            {legalDocuments.updatedAtLabel}
          </time>
        </p>
      }
    >
      <article className="lp-doc-card" aria-labelledby="legal-title">
        <p className="lp-doc-intro">{introduction}</p>
        <DocumentActions />
        {children}
      </article>
    </PublicPage>
  );
}
