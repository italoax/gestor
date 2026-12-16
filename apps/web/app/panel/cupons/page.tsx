import { loadSitePage } from '../../../lib/siteBackend.ts';
import { CouponsScreen } from '../../../features/cupons/CouponsScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Cupons | Gestor IXTV' };
export default async function Page() {
  return <CouponsScreen data={await loadSitePage()} />;
}
