import { publicPageMetadata, publicViewport } from '../../lib/publicMetadata.ts';
import {
  supportEmail,
  supplierIdentity,
} from '../../../../shared/consumerSupport.ts';
import {
  publicSiteUrl,
  publicWhatsAppPhone,
} from '../../../../shared/publicBusiness.ts';
import { PublicPage } from '../../features/inicio/PublicPage.tsx';

export const viewport = publicViewport;

export const metadata = publicPageMetadata({
  title: 'Sobre a IXTV Streaming',
  description:
    'Conheça a IXTV Streaming, seus planos mensais de TV online, formas de atendimento e informações da empresa.',
  path: '/sobre',
});

export default function AboutPage() {
  const supplier = supplierIdentity();
  const phone = publicWhatsAppPhone();
  const aboutStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${publicSiteUrl}/sobre#about`,
    url: `${publicSiteUrl}/sobre`,
    name: 'Sobre a IXTV Streaming',
    mainEntity: { '@id': `${publicSiteUrl}/#organization` },
  };

  return (
    <PublicPage kicker="Sobre a empresa" title="IXTV Streaming">
      <article className="lp-doc-card">
        <p>
          A IXTV Streaming oferece planos mensais de TV online: um para
          aparelhos com Android, Android TV e Fire OS, e outro para aparelhos
          que não usam Android, como iPhone, Smart TVs Samsung e LG, Roku e
          Xbox. A compatibilidade depende do modelo, do sistema e do
          aplicativo disponível.
        </p>
        <p>
          Antes de contratar, consulte a programação, confirme a compatibilidade
          do aparelho e combine as condições de pagamento e ativação com o
          atendimento.
        </p>
        <p>
          A IXTV Streaming atende online e não tem endereço comercial para
          atendimento presencial.
        </p>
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
          <strong>E-mail:</strong>{' '}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
        </p>
        {phone && (
          <p>
            <strong>WhatsApp:</strong>{' '}
            <a href={`https://wa.me/${phone}`}>Atendimento da IXTV Streaming</a>
          </p>
        )}
        <p>
          Veja os <a href="/termos-de-uso">Termos de Uso</a>, a{' '}
          <a href="/politica-de-privacidade">Política de Privacidade</a> ou{' '}
          <a href="/contato">entre em contato</a>.
        </p>
      </article>
      <div
        hidden
        dangerouslySetInnerHTML={{
          __html: `<script type="application/ld+json">${JSON.stringify(aboutStructuredData).replace(/</g, '\\u003c')}</script>`,
        }}
      />
    </PublicPage>
  );
}
