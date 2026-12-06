'use client';
import { PanelNotice } from '../ui/PanelNotice.tsx';
import { useEffect, useRef, useState } from 'react';

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const dirtyForms = useRef(new Set<HTMLFormElement>());
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const lifecycle = new AbortController();
    const options = { signal: lifecycle.signal };
    const connection = () => setOnline(navigator.onLine !== false);
    connection();
    window.addEventListener('online', connection, options);
    window.addEventListener('offline', connection, options);
    document.addEventListener(
      'input',
      (event) => {
        const form = (event.target as HTMLInputElement)?.form;
        if (event.isTrusted && form?.method.toLowerCase() === 'post')
          dirtyForms.current.add(form);
      },
      { ...options, capture: true },
    );
    const saved = (event: Event) =>
      dirtyForms.current.delete(event.target as HTMLFormElement);
    document.addEventListener('reset', saved, options);
    document.addEventListener('gestor:submit-success', saved, options);

    let timer: ReturnType<typeof setInterval> | undefined;
    let waitTimer: ReturnType<typeof setInterval> | undefined;
    let lastCheck = Date.now();
    let controlled = Boolean(navigator.serviceWorker?.controller);
    // Nunca recarrega no meio de um formulário, salvamento ou modal aberto.
    const busy = () =>
      Boolean(
        document.querySelector(
          'form[aria-busy="true"], dialog[open], .modal-overlay.open',
        ),
      ) || [...dirtyForms.current].some((form) => form.isConnected);
    const reloadWhenIdle = () => {
      if (!busy()) return location.reload();
      if (waitTimer) return;
      waitTimer = setInterval(() => {
        if (!busy()) location.reload();
      }, 2000);
    };
    const checkUpdate = () => {
      if (document.hidden || Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      void registration.current?.update().catch(() => {});
    };
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          // A primeira instalação só assume a página; versões novas recarregam.
          if (controlled) reloadWhenIdle();
          controlled = true;
        },
        options,
      );
      void navigator.serviceWorker
        .register('/__pwa/worker', { scope: '/', updateViaCache: 'none' })
        .then((value) => {
          if (lifecycle.signal.aborted) return;
          registration.current = value;
          // Versão nova instalada assume na hora (inclui workers antigos que
          // ainda esperavam o clique em "Atualizar").
          const activate = () =>
            value.waiting?.postMessage({ type: 'SKIP_WAITING' });
          activate();
          const watch = () => {
            const worker = value.installing;
            worker?.addEventListener(
              'statechange',
              () => {
                if (worker.state === 'installed') activate();
              },
              options,
            );
          };
          value.addEventListener('updatefound', watch, options);
          watch();
          document.addEventListener('visibilitychange', checkUpdate, options);
          window.addEventListener(
            'online',
            () => {
              lastCheck = 0;
              checkUpdate();
            },
            options,
          );
          timer = setInterval(checkUpdate, 60000);
        })
        .catch(() => {
          /* O site continua utilizavel se o navegador recusar o PWA. */
        });
    }
    return () => {
      lifecycle.abort();
      clearInterval(timer);
      clearInterval(waitTimer);
    };
  }, []);

  return (
    <>
      {children}
      {!online && (
        <PanelNotice
          className="pwa-app-notice"
          error
          title="Sem conexão"
          text="Reconecte para carregar ou salvar seus dados."
        />
      )}
    </>
  );
}
