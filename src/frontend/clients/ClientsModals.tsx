import { memo, type ComponentProps } from 'react';
import { PanelFlashNotice } from '../../../apps/web/components/ui/PanelFlashNotice.tsx';
import { ClientEditorDialog } from './ClientEditorDialog.tsx';
import { ClientMessageDialog } from './ClientMessageDialog.tsx';
import { ClientAccessDialog } from './ClientAccessDialog.tsx';

type ClientsModalsProps = ComponentProps<typeof ClientEditorDialog> & {
  noticeSuccess?: string[];
  noticeError?: string[];
};

export const ClientsModals = memo(function ClientsModals({
  noticeSuccess,
  noticeError,
  ...editorProps
}: ClientsModalsProps) {
  return (
    <>
      <ClientMessageDialog mensagens={editorProps.mensagens} csrfToken={editorProps.csrfToken} />
      <ClientEditorDialog {...editorProps} />
      <PanelFlashNotice success={noticeSuccess} error={noticeError} />
      <ClientAccessDialog csrfToken={editorProps.csrfToken} />
    </>
  );
});
