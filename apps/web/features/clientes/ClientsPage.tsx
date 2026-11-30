import { useState } from 'react';
import { ClientHistory } from './ClientHistory.tsx';
import { ClientsList } from './ClientsList.tsx';
import { ClientEditorDialog } from './ClientEditorDialog.tsx';
import { ClientMessageDialog } from './ClientMessageDialog.tsx';
import { ClientAccessDialog } from './ClientAccessDialog.tsx';
import { PanelFlashNotice } from '../../components/ui/PanelNotice.tsx';
import { useClientForm } from './useClientForm.ts';
import { useClientRenewal } from './useClientRenewal.ts';
import { RenewalModals } from './RenewalModals.tsx';
import { TrialCreateDialog } from './TrialCreateDialog.tsx';
import { captureDialogReturnFocus } from '../../lib/browser/dialog-focus.ts';

export function ClientsPage({
  data,
}: {
  data?: any;
}) {
  const clientForm = useClientForm(Boolean(data?.verTestes));
  const [historyClient, setHistoryClient] = useState(null);
  const [addingTrial, setAddingTrial] = useState(false);
  const renewal = useClientRenewal(data);
  return (
    <div
      data-clients-controller=""
      onClick={(event) => {
        if (data?.verTestes && (event.target as HTMLElement).closest('button[data-create-trial]')) {
          setAddingTrial(true);
          return;
        }
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
          'button[data-client-history]',
        );
        if (button)
          setHistoryClient({
            id: button.dataset.clientHistory,
            name: button.dataset.clientName,
            returnFocus: captureDialogReturnFocus(button),
          });
        clientForm.onPageClick(event);
        renewal.onPageClick(event);
      }}
      onSubmit={clientForm.onPageSubmit}
    >
      <link
        rel="stylesheet"
        href={data?.clientStylesheet || '/assets/css/native-clients.css'}
      />
      <ClientsList {...data} />
      <ClientMessageDialog mensagens={data.mensagens} csrfToken={data.csrfToken} />
      <ClientEditorDialog {...data} clientForm={clientForm} />
      <PanelFlashNotice success={data.noticeSuccess} error={data.noticeError} />
      <ClientAccessDialog csrfToken={data.csrfToken} />
      {addingTrial && <TrialCreateDialog data={data} onClose={() => setAddingTrial(false)} />}
      <RenewalModals {...data} renewal={renewal} />
      {historyClient && (
        <ClientHistory
          client={historyClient}
          onClose={() => setHistoryClient(null)}
        />
      )}
    </div>
  );
}
