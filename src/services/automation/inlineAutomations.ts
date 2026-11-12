interface AutomationJobs {
  start(): void;
  stop(): Promise<void>;
}

// Não bloqueia a abertura do site. O encerramento espera a carga dos módulos
// e os envios em andamento antes de o backend fechar o pool compartilhado.
export function createInlineAutomations({
  enabled,
  load,
  onReady = () => {},
  onError,
}: {
  enabled: boolean;
  load: () => Promise<AutomationJobs>;
  onReady?: () => void;
  onError: (error: unknown) => void;
}) {
  let pending: Promise<void> | undefined;
  let closing: Promise<void> | undefined;
  let jobs: AutomationJobs | undefined;
  let stopping = false;
  return {
    start() {
      if (!enabled || stopping) return Promise.resolve();
      pending ??= Promise.resolve()
        .then(load)
        .then((loaded) => {
          jobs = loaded;
          if (stopping) return;
          jobs.start();
          onReady();
        })
        .catch(onError);
      return pending;
    },
    stop() {
      stopping = true;
      closing ??= Promise.resolve(pending).then(() => jobs?.stop());
      return closing;
    },
  };
}
