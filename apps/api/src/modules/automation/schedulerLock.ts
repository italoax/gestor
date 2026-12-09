import { db } from '../../core/db/mysql.ts';
import { withNamedLock } from '../../core/db/namedLock.ts';

export function withSchedulerLock<T>(
  name: string,
  run: () => Promise<T>,
): Promise<{ acquired: boolean; value?: T }> {
  return withNamedLock(() => db.getConnection(), `ixtv:${name}`, run);
}
