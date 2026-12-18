import { publicSiteUrl } from '../../../shared/publicBusiness.ts';

// Imagem de compartilhamento (WhatsApp, Facebook, X) das páginas públicas.
export const publicShareImage = {
  url: `${publicSiteUrl}/assets/images/og-ixstreaming.png`,
  width: 1200,
  height: 630,
  alt: 'IXTV Streaming: assista TV online no aparelho que você já tem',
};

// Cor da barra do navegador no celular: o topo roxo das páginas públicas.
export const publicViewport = { themeColor: '#1d0a2e' };

// Metadados comuns das páginas públicas indexáveis.
export function publicPageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const url = `${publicSiteUrl}${path}`;
  return {
    title,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: 'IXTV Streaming',
      locale: 'pt_BR',
      type: 'website',
      images: [publicShareImage],
    },
    twitter: { card: 'summary_large_image', images: [publicShareImage.url] },
  };
}
