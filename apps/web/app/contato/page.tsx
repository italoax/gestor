import { publicPageMetadata, publicViewport } from '../../lib/publicMetadata.ts';
import {
  supportEmail,
  supplierIdentity,
} from '../../../../shared/consumerSupport.ts';
import {
  publicOrganizationSchema,
  publicSiteUrl,
  publicWhatsAppPhone,
} from '../../../../shared/publicBusiness.ts';
import { PublicPage } from '../../features/inicio/PublicPage.tsx';

export const viewport = publicViewport;

export const metadata = publicPageMetadata({
  title: 'Contato | IXTV Streaming',
  description:
    'Fale com a IXTV Streaming para tirar dúvidas, solicitar atendimento ou tratar de cancelamento e privacidade.',
  path: '/contato',
});

export default function ContactPage() {
  const supplier = supplierIdentity();
  const phone = publicWhatsAppPhone();
  const whatsappUrl = phone
    ? `https://wa.me/${phone}`
    : `${publicSiteUrl}/#atendimento`;
  const contactStructuredData = {
    '@context': 'https://schema.org',
    ...publicOrganizationSchema(),
  };

  return (
    <PublicPage kicker="Atendimento" title="Fale com a IXTV Streaming">
      <article className="lp-doc-card">
        <p>
          Para dúvidas sobre planos, suporte, cancelamento ou privacidade, fale
          com a nossa equipe pelos canais abaixo.
        </p>
        <p>
          O atendimento é online; a empresa não tem endereço comercial para
          atendimento presencial.
        </p>
        <div className="lp-contact-grid">
          <a className="lp-contact-option" href={whatsappUrl}>
            <strong>WhatsApp</strong>
            <span>Atendimento pelo WhatsApp</span>
          </a>
          <a className="lp-contact-option" href={`mailto:${supportEmail}`}>
            <strong>E-mail</strong>
            <span>{supportEmail}</span>
          </a>
        </div>
        {supplier.name && (
          <p>
            <strong>Razão social:</strong> {supplier.name}
          </p>
        )}
        {supplier.cnpj && (
          <p>
            <strong>CNPJ:</strong>{' '}
            <data value={supplier.cnpj}>{supplier.cnpj}</data>
          </p>
        )}
        {supplier.address && <address>{supplier.address}</address>}
        <p>
          Consulte também a{' '}
          <a href="/politica-de-privacidade">Política de Privacidade</a> e os{' '}
          <a href="/termos-de-uso">Termos de Uso</a>.
        </p>
      </article>
      <div
        hidden
        dangerouslySetInnerHTML={{
          __html: `<script type="application/ld+json">${JSON.stringify(contactStructuredData).replace(/</g, '\\u003c')}</script>`,
        }}
      />
    </PublicPage>
  );
}
