import { headers } from 'next/headers';
import { themeBootstrapSource } from '../../../shared/theme.ts';
import { PwaProvider } from '../components/pwa/PwaProvider.tsx';
import { publicAssetUrl } from '../lib/publicAssets.ts';
import { isPublicInfoPage } from '../../../shared/pageRoutes.ts';
import { ErrorReporter } from '../components/ErrorReporter.tsx';

export const metadata = {
  title: 'Gestor IXTV',
  robots: { index: false, follow: false },
  manifest: '/__pwa/manifest',
  // Navegadores de celular transformam telefones da tabela de clientes em
  // links depois do HTML chegar, e o React acusa erro de hidratação.
  formatDetection: { telephone: false, email: false, address: false },
  appleWebApp: {
    capable: true,
    title: 'Gestor IXTV',
    // "default": o iPhone pinta a barra do relógio com a theme-color de cada
    // tema e escolhe sozinho entre texto preto e branco.
    statusBarStyle: 'default',
  },
  icons: {
    icon: publicAssetUrl('/favicon.svg'),
    apple: publicAssetUrl('/apple-touch-icon.png'),
  },
};
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Cor do tema padrão (claro); o tema escolhido ajusta depois.
  themeColor: '#ffffff',
};

export default async function RootLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const request = await headers();
  const pageUrl = new URL(
    request.get('x-gestor-page-url') || '/',
    'http://gestor.local',
  );
  const path = pageUrl.pathname;
  const bodyClass =
    path === '/'
      ? 'site-effects'
      : isPublicInfoPage(path)
        ? 'site-page'
        : path === '/login' || path === '/login/redefinir' || path === '/register'
          ? 'login-page'
          : path.startsWith('/area-cliente') || /^\/(pagar|p)\//.test(path)
            ? path === '/area-cliente' &&
              pageUrl.searchParams.get('embedded') === '1'
              ? 'portal-embedded-login'
              : ''
            : 'page-app';
  return (
    <html lang="pt-br" suppressHydrationWarning>
      <head>
        {/* O painel tem tema próprio: pede ao Dark Reader para não recolorir. */}
        <meta name="darkreader-lock" />
        <script
          id="restore-theme"
          nonce={request.get('x-nonce') || undefined}
          dangerouslySetInnerHTML={{ __html: themeBootstrapSource }}
        />
      </head>
      <body className={bodyClass}>
        <link
          rel="stylesheet"
          href={publicAssetUrl('/assets/css/panel-feedback.css')}
          precedence="feedback"
        />
        <link
          rel="stylesheet"
          href={publicAssetUrl('/assets/css/pwa.css')}
          precedence="pwa"
        />
        <ErrorReporter />
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
