import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { supportEmail, supplierIdentity } from '../../../../shared/consumerSupport.ts';
import {
  publicOrganizationSchema,
  publicSiteUrl,
  publicWhatsAppPhone,
} from '../../../../shared/publicBusiness.ts';
import { SiteFooter } from '../../features/inicio/SiteFooter.tsx';

export const metadata = {
  title: 'Contato | IX Streaming',
  description:
    'Fale com a IX Streaming para tirar dúvidas, solicitar atendimento ou tratar de cancelamento e privacidade.',
  alternates: { canonical: 'https://ixstreaming.com.br/contato' },
  robots: { index: true, follow: true },
};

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
    <>
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/ix-streaming.css')} />
      <header className="site-header wrap">
        <a className="brand" href="/" aria-label="IX Streaming, início">
          IX STREAMING
        </a>
        <nav aria-label="Menu principal">
          <a href="/">Voltar ao site</a>
          <a href="/politica-de-privacidade">Privacidade</a>
          <a href="/termos-de-uso">Termos de Uso</a>
        </nav>
      </header>
      <main id="conteudo" className="wrap legal-document">
        <article>
          <p className="eyebrow">ATENDIMENTO</p>
          <h1>Fale com a IX Streaming</h1>
          <p>
            Para dúvidas sobre planos, suporte, cancelamento ou privacidade,
            fale com a nossa equipe pelos canais abaixo.
          </p>
          <p>O atendimento é online; a empresa não tem endereço comercial para atendimento presencial.</p>
          <p>
            <strong>E-mail:</strong> <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
          <p><strong>WhatsApp:</strong> <a href={whatsappUrl}>Atendimento pelo WhatsApp</a></p>
          {supplier.name && <p><strong>Razão social:</strong> {supplier.name}</p>}
          {supplier.cnpj && <p><strong>CNPJ:</strong> <data value={supplier.cnpj}>{supplier.cnpj}</data></p>}
          {supplier.address && <address>{supplier.address}</address>}
          <p>
            Consulte também a <a href="/politica-de-privacidade">Política de Privacidade</a>{' '}
            e os <a href="/termos-de-uso">Termos de Uso</a>.
          </p>
        </article>
      </main>
      <SiteFooter year={new Date().getFullYear()} />
      <div hidden dangerouslySetInnerHTML={{ __html: `<script type="application/ld+json">${JSON.stringify(contactStructuredData).replace(/</g, '\\u003c')}</script>` }} />
    </>
  );
}
