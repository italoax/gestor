import { loadSitePage } from '../../../lib/siteBackend.ts';
import { ReportsScreen } from '../../../features/relatorios/ReportsScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Relatórios | Gestor IXTV' };
export default async function Page() {
  return <ReportsScreen data={await loadSitePage()} />;
}
