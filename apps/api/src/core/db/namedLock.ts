import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

// Trava do MySQL (GET_LOCK) que vale enquanto `run` roda. A trava pertence à
// conexão que a pegou, e essa conexão fica parada enquanto `run` usa outras da
// pool. O MySQL remoto derruba conexões ociosas em 20s (ver poolLifecycle.ts) e
// a trava some junto, sem aviso: outra cópia entraria no meio do trabalho. Por
// isso a conexão recebe um SELECT 1 periódico até o fim.
export async function withNamedLock<T>(
  getConnection: () => Promise<PoolConnection>,
  lockName: string,
  run: () => Promise<T>,
  { keepAliveMs = 10_000 } = {},
): Promise<{ acquired: boolean; value?: T }> {
  const connection = await getConnection();
  let acquired = false;
  let broken = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let pinging: Promise<unknown> | undefined;
  try {
    const [rows] = await connection.query<RowDataPacket[]>(
      'SELECT GET_LOCK(?, 0) AS acquired',
      [lockName],
    );
    acquired = Number(rows[0]?.acquired) === 1;
    if (!acquired) return { acquired: false };
    timer = setInterval(() => {
      if (pinging || broken) return;
      pinging = connection
        .query('SELECT 1')
        .catch(() => {
          broken = true;
        })
        .finally(() => {
          pinging = undefined;
        });
    }, keepAliveMs);
    timer.unref?.();
    return { acquired: true, value: await run() };
  } finally {
    clearInterval(timer);
    await pinging;
    if (acquired && !broken)
      await connection
        .query('SELECT RELEASE_LOCK(?)', [lockName])
        .catch(() => {
          broken = true;
        });
    // Uma conexão que caiu não volta para a pool.
    if (broken) connection.destroy();
    else connection.release();
  }
}
