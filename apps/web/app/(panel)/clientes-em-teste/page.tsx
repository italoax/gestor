import { loadClientsPage } from '../../../lib/backend.ts';
import { ClientsScreen } from '../../../features/clientes/ClientsScreen.tsx';
import { clientListQuery } from '../../../../../src/shared/clientListQuery.ts';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Teste | Gestor IXTV' };

export default async function TrialClientsPage({ searchParams }: { searchParams?: any }) {
  const query = await searchParams;
  const data = await loadClientsPage(clientListQuery({ ...query, testes: '1' }).query);
  return <ClientsScreen key="testes" data={{ ...data, currentPath: '/clientes-em-teste' }} />;
}
