import { headers } from 'next/headers';
import { loadClientsPage } from '../../lib/backend.ts';
import { loadSitePage } from '../../lib/siteBackend.ts';
import { PersistentPanel } from '../../components/layout/PanelShell.tsx';
import { PanelStyles } from '../../components/layout/PanelStyles.tsx';
import { panelShellData } from '../../lib/panelData.ts';
import { panelStatusBootstrap } from '../../../../src/shared/panelStatus.ts';
import { clientListQuery } from '../../../../src/shared/clientListQuery.ts';

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const request = await headers();
  const pageUrl = new URL(
    request.get('x-gestor-page-url') || '/dashboard',
    'http://gestor.local',
  );
  const data =
    ['/clientes', '/clientes-em-teste'].includes(pageUrl.pathname)
      ? await loadClientsPage(clientListQuery({
          ...Object.fromEntries(pageUrl.searchParams),
          testes: pageUrl.pathname === '/clientes-em-teste' ? '1' : pageUrl.searchParams.get('testes'),
        }).query)
      : await loadSitePage();
  return (
    <>
      <PanelStyles />
      <script
        id="restore-panel-status"
        nonce={request.get('x-nonce') || undefined}
        dangerouslySetInnerHTML={{ __html: panelStatusBootstrap(data.user.id) }}
      />
      <PersistentPanel data={panelShellData(data, pageUrl.pathname)}>
        {children}
      </PersistentPanel>
    </>
  );
}
