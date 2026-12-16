import { loadSitePage } from '../../../../lib/siteBackend.ts';
import { PixTextOnlyScreen } from '../../../../features/pix-texto/PixTextOnlyScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pix em texto | Gestor IXTV' };
export default async function Page() {
  return <PixTextOnlyScreen data={await loadSitePage()} />;
}
