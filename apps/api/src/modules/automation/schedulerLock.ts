import type { RowDataPacket } from 'mysql2/promise';
import { db } from '../../core/db/mysql.ts';

export async function withSchedulerLock<T>(
  name: string,
  run: () => Promise<T>,
): Promise<{ acquired: boolean; value?: T }> {
  const connection = await db.getConnection();
  const lockName = `ixtv:${name}`;
  let acquired = false;
  try {
    const [rows] = await connection.query<RowDataPacket[]>(
      'SELECT GET_LOCK(?, 0) AS acquired',
      [lockName],
    );
    acquired = Number(rows[0]?.acquired) === 1;
    if (!acquired) return { acquired: false };
    return { acquired: true, value: await run() };
  } finally {
    if (acquired)
      await connection
        .query('SELECT RELEASE_LOCK(?)', [lockName])
        .catch(() => undefined);
    connection.release();
  }
}
