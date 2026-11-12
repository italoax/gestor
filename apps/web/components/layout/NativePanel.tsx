'use client';
import { PanelStyles } from './PanelStyles.tsx';
import { PanelShell } from './PanelShell.tsx';
import { PanelFlashNotice } from '../ui/PanelNotice.tsx';
import { PanelControllers } from './PanelControllers.tsx';

export function NativePanel({
  data,
  path,
  children,
}: {
  data?: any;
  path?: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <PanelStyles />
      <meta name="csrf-token" content={data.page.csrfToken} />
      <PanelShell data={{ ...data, currentPath: path }}>
        <PanelFlashNotice success={data.success} error={data.error} />
        {children}
      </PanelShell>
      <PanelControllers revision={data} />
    </>
  );
}
