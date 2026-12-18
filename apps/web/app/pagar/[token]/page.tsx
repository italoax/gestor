import { loadSitePage } from '../../../lib/siteBackend.ts';
import { PaymentScreen } from '../../../features/pagamentos/PaymentScreen.tsx';
export const dynamic = 'force-dynamic';
// Cor da barra do celular igual ao fundo desta página.
export const viewport = { themeColor: '#0b1220' };
export const metadata = {
  title: 'Pagamento | IXTV Streaming',
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <PaymentScreen data={await loadSitePage()} />;
}
