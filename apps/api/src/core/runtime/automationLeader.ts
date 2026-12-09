// Quando a hospedagem abre mais de uma cópia do backend, só uma deve rodar as
// automações (cobranças, backup, limpezas, monitor). A escolhida segura uma
// trava do MySQL (GET_LOCK) numa conexão própria; a trava some sozinha se essa
// cópia morrer ou perder a conexão, e a outra assume na próxima tentativa.
// Cada agendador continua com a própria trava, então mesmo uma troca no meio
// de um envio não duplica nada.

export interface LeaderConnection {
  query(sql: string, values?: unknown[]): Promise<unknown>;
  release(): void;
  destroy?(): void;
}

const acquired = (result: unknown) => {
  const rows = Array.isArray(result) ? result[0] : undefined;
  const row = Array.isArray(rows) ? rows[0] : undefined;
  return Number((row as { acquired?: unknown } | undefined)?.acquired) === 1;
};

export function createAutomationLeader({
  connect,
  start,
  stop,
  lockName = 'ixtv:automations-leader',
  retryMs = 60_000,
  // O MySQL remoto derruba conexões ociosas em 20s (ver poolLifecycle.ts), e a
  // conexão da trava fica fora da pool, sem o ping dela: precisa de um próprio.
  keepAliveMs = 10_000,
  log = (_text: string) => {},
}: {
  connect: () => Promise<LeaderConnection>;
  start: () => void;
  stop: () => Promise<void>;
  lockName?: string;
  retryMs?: number;
  keepAliveMs?: number;
  log?: (text: string) => void;
}) {
  let connection: LeaderConnection | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false;
  let stopping = false;
  let waitingLogged = false;
  let attempt: Promise<void> | undefined;

  function schedule(delay: number, run: () => Promise<void>) {
    clearTimeout(timer);
    if (stopping) return;
    timer = setTimeout(() => {
      attempt = run();
    }, delay);
    timer.unref?.();
  }

  function drop() {
    const current = connection;
    connection = undefined;
    if (!current) return;
    // destroy fecha a conexão de vez, o que solta a trava no MySQL.
    if (current.destroy) current.destroy();
    else current.release();
  }

  async function keepAlive() {
    try {
      await connection!.query('SELECT 1');
      schedule(keepAliveMs, keepAlive);
    } catch (error) {
      // A conexão caiu e a trava foi junto. As automações já iniciadas não
      // podem ser reiniciadas; seguem rodando protegidas pelas travas de cada
      // agendador, e esta cópia tenta voltar a segurar a trava.
      drop();
      log(
        `! Conexão da trava das automações caiu (${(error as Error)?.message || error}); tentando recuperar.`,
      );
      schedule(5_000, tryLead);
    }
  }

  async function tryLead() {
    if (stopping) return;
    let candidate: LeaderConnection | undefined;
    try {
      candidate = await connect();
      const result = await candidate.query('SELECT GET_LOCK(?, 0) AS acquired', [
        lockName,
      ]);
      if (stopping || !acquired(result)) {
        candidate.release();
        candidate = undefined;
        if (!stopping && !started && !waitingLogged) {
          waitingLogged = true;
          log('  Automações em espera: outra cópia do site já está rodando.');
        }
        schedule(retryMs, tryLead);
        return;
      }
      connection = candidate;
      candidate = undefined;
      if (!started) {
        started = true;
        log(
          waitingLogged
            ? '  Automações assumidas por esta cópia (a anterior saiu).'
            : '  Automações rodando nesta cópia.',
        );
        start();
      }
      schedule(keepAliveMs, keepAlive);
    } catch (error) {
      candidate?.release();
      log(
        `! Não foi possível verificar a trava das automações (${(error as Error)?.message || error}); nova tentativa em ${Math.round(retryMs / 1000)}s.`,
      );
      schedule(retryMs, tryLead);
    }
  }

  return {
    start() {
      if (stopping || attempt) return;
      attempt = tryLead();
      return attempt;
    },
    get leading() {
      return Boolean(connection);
    },
    async stop() {
      stopping = true;
      clearTimeout(timer);
      await attempt?.catch(() => undefined);
      try {
        if (started) await stop();
      } finally {
        if (connection) {
          await connection
            .query('SELECT RELEASE_LOCK(?)', [lockName])
            .catch(() => undefined);
          drop();
        }
      }
    },
  };
}
