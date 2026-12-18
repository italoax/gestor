import { loadSitePage } from '../../lib/siteBackend.ts';
import { PortalScreen } from '../../features/area-cliente/PortalScreen.tsx';
export const dynamic = 'force-dynamic';
// Cor da barra do celular igual ao fundo desta página.
export const viewport = { themeColor: '#100d14' };
export const metadata = {
  title: 'Área do cliente | IXTV Streaming',
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <PortalScreen data={await loadSitePage()} />;
}
