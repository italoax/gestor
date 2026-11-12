// Usa meses de calendário, preservando o mês anterior completo para o painel.
export function transactionHistoryCutoff(today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today))
    throw new Error('Data inválida para a retenção das transações.');
  const [year, month, day] = today.split('-').map(Number);
  const date = new Date(`${today}T00:00:00Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== today
  )
    throw new Error('Data inválida para a retenção das transações.');
  const cutoff = new Date(Date.UTC(year, month - 3, 1));
  const lastDay = new Date(
    Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0),
  ).getUTCDate();
  cutoff.setUTCDate(Math.min(day, lastDay));
  return cutoff.toISOString().slice(0, 10);
}

// O intervalo curto protege a detecção de pagamentos duplicados, inclusive
// quando um pagamento recém-registrado tem uma data retroativa.
export const TRANSACTION_RETENTION_WHERE =
  'data < :historyCutoff AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)';

export function createTransactionHistoryRetention({
  enabled,
  today,
  execute,
  beforeCleanup = async () => {},
  onError,
  onCleanup = (_deleted: number, _cutoff: string) => {},
}: {
  enabled: () => boolean;
  today: () => string;
  execute: (
    sql: string,
    params: Record<string, string>,
  ) => Promise<{ affectedRows: number }>;
  beforeCleanup?: () => Promise<unknown>;
  onError: (error: unknown) => void;
  onCleanup?: (deleted: number, cutoff: string) => void;
}) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let pending: Promise<void> | undefined;
  let stopping = false;
  let lastCleanedDay: string | undefined;

  function check() {
    if (stopping || !enabled()) return Promise.resolve();
    if (pending) return pending;
    const day = today();
    if (day === lastCleanedDay) return Promise.resolve();
    pending = Promise.resolve()
      .then(async () => {
        const cutoff = transactionHistoryCutoff(day);
        await beforeCleanup();
        let deleted = 0;
        while (!stopping && enabled()) {
          const result = await execute(
            `DELETE FROM transacoes WHERE ${TRANSACTION_RETENTION_WHERE} ORDER BY id LIMIT 1000`,
            { historyCutoff: cutoff },
          );
          deleted += result.affectedRows;
          if (result.affectedRows < 1000) {
            lastCleanedDay = day;
            if (deleted > 0) onCleanup(deleted, cutoff);
            return;
          }
        }
      })
      .catch(onError)
      .finally(() => {
        pending = undefined;
      });
    return pending;
  }

  return {
    check,
    start() {
      if (stopping || !enabled() || timer) return;
      // Limpa ao iniciar e diariamente; uma falha pode ser retomada a cada hora.
      timer = setInterval(() => void check(), 60 * 60 * 1000);
      timer.unref?.();
      void check();
    },
    async stop() {
      stopping = true;
      clearInterval(timer);
      timer = undefined;
      await pending;
    },
  };
}
