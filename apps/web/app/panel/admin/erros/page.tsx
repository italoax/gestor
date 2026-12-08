import { loadSitePage } from '../../../../lib/siteBackend.ts';
import { ErrorReportsScreen } from '../../../../features/erros/ErrorReportsScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Erros do sistema | Gestor IXTV' };
export default async function Page() {
  return <ErrorReportsScreen data={await loadSitePage()} />;
}
