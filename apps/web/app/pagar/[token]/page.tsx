import { loadSitePage } from '../../../lib/siteBackend.ts';
import { PaymentScreen } from '../../../features/pagamentos/PaymentScreen.tsx';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Pagamento | ixstreaming',
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <PaymentScreen data={await loadSitePage()} />;
}
