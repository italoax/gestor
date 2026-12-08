'use client';
import { useEffect } from 'react';
import { PaymentUnavailable } from '../../../features/pagamentos/PaymentUnavailable.tsx';
import { reportBrowserError } from '../../../lib/browser/errorReporter.ts';
export default function PaymentError({ error }: { error: Error }) {
  useEffect(() => {
    reportBrowserError(error, 'Página de pagamento quebrou');
  }, [error]);
  return <PaymentUnavailable />;
}
