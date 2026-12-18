import { loadSitePage } from '../../lib/siteBackend.ts';
import { PanelStyles } from '../../components/layout/PanelStyles.tsx';
import { LoginScreen } from '../../features/login/LoginScreen.tsx';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Login | Gestor IXTV' };
// O login é sempre escuro, nos dois temas.
export const viewport = { themeColor: '#12071d', interactiveWidget: 'resizes-content' as const };
export default async function LoginPage() {
  const data = await loadSitePage();
  return (
    <>
      <PanelStyles scope="login" />
      <LoginScreen data={data} />
    </>
  );
}
