import { loadSitePage } from '../../../lib/siteBackend.ts';
import { PanelStyles } from '../../../components/layout/PanelStyles.tsx';
import { ResetPasswordScreen } from '../../../features/login/ResetPasswordScreen.tsx';

export const dynamic = 'force-dynamic';
// O login é sempre escuro, nos dois temas.
export const viewport = { themeColor: '#12071d', interactiveWidget: 'resizes-content' as const };
export const metadata = {
  title: 'Criar nova senha | Gestor IXTV',
  // O link leva o código na URL: não vai para outros sites nem para buscadores.
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};
export default async function ResetPasswordPage() {
  const data = await loadSitePage();
  return (
    <>
      <PanelStyles scope="login" />
      <ResetPasswordScreen data={data} />
    </>
  );
}
