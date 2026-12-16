import { loadSitePage } from '../../../lib/siteBackend.ts';
import { AutoReplyScreen } from '../../../features/respostas/AutoReplyScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Respostas automáticas | Gestor IXTV' };
export default async function Page() {
  return <AutoReplyScreen data={await loadSitePage()} />;
}
