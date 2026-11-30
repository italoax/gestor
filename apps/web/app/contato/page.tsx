import { supportEmail, supplierIdentity } from '../../../../shared/consumerSupport.ts';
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
  const phone = (process.env.IX_STREAMING_WHATSAPP ?? '5531982453768').replace(
    /\D/g,
    '',
  );
  const contactPoint = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: supplier.name || 'IX Streaming',
    url: 'https://ixstreaming.com.br/',
    email: supportEmail,
    ...(supplier.address
      ? { address: { '@type': 'PostalAddress', streetAddress: supplier.address } }
      : {}),
    ...( /^\d{10,15}$/.test(phone)
      ? { telephone: `+${phone}`, contactPoint: { '@type': 'ContactPoint', telephone: `+${phone}`, contactType: 'customer service', availableLanguage: 'Portuguese' } }
      : {}),
  };
  const whatsappUrl = /^\d{10,15}$/.test(phone)
    ? `https://wa.me/${phone}`
    : 'https://ixstreaming.com.br/#atendimento';

  return (
    <>
      <link rel="stylesheet" href="/assets/css/ix-streaming.css" />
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
      <div hidden dangerouslySetInnerHTML={{ __html: `<script type="application/ld+json">${JSON.stringify(contactPoint).replace(/</g, '\\u003c')}</script>` }} />
    </>
  );
}
