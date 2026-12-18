import { publicShareImage, publicViewport } from '../lib/publicMetadata.ts';
import { loadSitePage } from '../lib/siteBackend.ts';
import { publicAssetUrl } from '../lib/publicAssets.ts';
import { LandingContent } from '../features/inicio/LandingContent.tsx';
import { LandingControllers } from '../features/inicio/LandingControllers.tsx';
import { publicOrganizationSchema, publicSiteUrl } from '../../../shared/publicBusiness.ts';
import { publicSiteFacts } from '../../../shared/publicSiteFacts.ts';

export const dynamic = 'force-dynamic';
const title = 'IXTV Streaming | IPTV e planos de TV online';
const description =
  'Conheça a IXTV Streaming: planos de IPTV e TV online a partir de R$ 25 por mês. Confira aparelhos compatíveis e tire suas dúvidas pelo WhatsApp.';
export const metadata = {
  title,
  description,
  robots: { index: true, follow: true },
  alternates: { canonical: 'https://ixstreaming.com.br/' },
  appleWebApp: {
    capable: true,
    title: 'IX TV',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    title,
    description:
      'Planos de IPTV e TV online a partir de R$ 25 por mês. Confira as opções e aparelhos compatíveis na IXTV Streaming.',
    url: 'https://ixstreaming.com.br/',
    siteName: 'IXTV Streaming',
    locale: 'pt_BR',
    type: 'website',
    images: [publicShareImage],
  },
  twitter: { card: 'summary_large_image', images: [publicShareImage.url] },
};
export const viewport = publicViewport;
const organization = publicOrganizationSchema();
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    organization,
    {
      '@type': 'WebSite',
      '@id': `${publicSiteUrl}/#website`,
      name: 'IXTV Streaming',
      url: `${publicSiteUrl}/`,
      inLanguage: 'pt-BR',
      publisher: { '@id': `${publicSiteUrl}/#organization` },
    },
    {
      '@type': 'Service',
      '@id': `${publicSiteUrl}/#planos`,
      name: 'Planos mensais de TV online',
      serviceType: 'Assinatura mensal de canais de TV online',
      description:
        'Planos mensais com compatibilidade de aparelhos confirmada pelo atendimento.',
      provider: { '@id': `${publicSiteUrl}/#organization` },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Planos IXTV Streaming',
        itemListElement: publicSiteFacts.plans.map((plan) => ({
          '@type': 'Offer',
          name: plan.name,
          price: plan.monthlyPrice.toFixed(2),
          priceCurrency: plan.currency,
          url: `${publicSiteUrl}/contato`,
          category: 'Plano mensal',
          itemOffered: {
            '@type': 'Service',
            name: plan.name,
            description: plan.summary,
          },
        })),
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${publicSiteUrl}/#perguntas-frequentes`,
      mainEntity: publicSiteFacts.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    },
  ],
};
export default async function Page() {
  const data = await loadSitePage();
  return (
    <>
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/ix-streaming.css')}
      />
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/visual-effects.css')}
      />
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/landing.css')} />
      <div
        hidden
        dangerouslySetInnerHTML={{
          // Mantém o JSON-LD no HTML inicial sem montar uma tag script pelo React.
          __html: `<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`,
        }}
      />
      <LandingContent data={data} />
      <LandingControllers />
    </>
  );
}
