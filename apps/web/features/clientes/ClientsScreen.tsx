'use client';
import {
  useLayoutEffect,
  useEffect,
  useCallback,
  useRef,
  useTransition,
} from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ClientsPage } from './ClientsPage.tsx';
import { PanelShell } from '../../components/layout/PanelShell.tsx';
import { PanelFlashNotice } from '../../components/ui/PanelNotice.tsx';
import { PanelControllers } from '../../components/layout/PanelControllers.tsx';
import { Icon } from '../../components/ui/primitives.tsx';
import { PanelStyles } from '../../components/layout/PanelStyles.tsx';

export function ClientsScreen({ data }: { data?: any }) {
  const filterQuery = useSearchParams().toString();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const navigate = useCallback(
    (href: string) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => startTransition(() => router.replace(href, { scroll: false })),
        250,
      );
    },
    [router],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    document.body.className = 'page-app';
  }, []);
  return (
    <>
      <PanelStyles />
      <meta name="csrf-token" content={data.page.csrfToken} />
      <PanelShell data={data}>
        <PanelFlashNotice
          key={`notice-${data.page.now}`}
          success={data.success}
          error={data.error}
        />
        <div
          data-react-page="clientes"
          id="next-clientes-root"
          aria-busy={pending}
        >
          <ClientsPage
            data={{ ...data.page, filterQuery, onQueryChange: navigate }}
          />
        </div>
        <PanelControllers revision={data.page.now} />
        <div hidden>
          {['calendar', 'edit', 'plus'].map((name) => (
            <span key={name} data-ui-icon-source={name}>
              <Icon name={name} />
            </span>
          ))}
        </div>
      </PanelShell>
    </>
  );
}
