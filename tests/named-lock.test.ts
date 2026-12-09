// Trava nomeada do MySQL (apps/api/src/core/db/namedLock.ts): a conexão que
// segura a trava precisa receber SELECT 1 enquanto o trabalho roda, senão o
// MySQL remoto a derruba por ociosidade e a trava some no meio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withNamedLock } from '../apps/api/src/core/db/namedLock.ts';

function fakeConnection({ lockFree = true, failPing = false } = {}) {
  const calls: string[] = [];
  const connection = {
    calls,
    async query(sql: string) {
      calls.push(sql);
      if (sql === 'SELECT 1' && failPing) throw new Error('conexão perdida');
      if (sql.startsWith('SELECT GET_LOCK'))
        return [[{ acquired: lockFree ? 1 : 0 }]];
      return [[]];
    },
    release: () => calls.push('release'),
    destroy: () => calls.push('destroy'),
  };
  return connection;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('mantém a conexão viva enquanto o trabalho roda e solta no fim', async () => {
  const connection = fakeConnection();
  const result = await withNamedLock(
    async () => connection as any,
    'teste',
    async () => {
      await wait(60);
      return 'ok';
    },
    { keepAliveMs: 10 },
  );
  assert.deepEqual(result, { acquired: true, value: 'ok' });
  assert.ok(connection.calls.filter((sql) => sql === 'SELECT 1').length >= 2);
  assert.deepEqual(connection.calls.slice(-2), [
    'SELECT RELEASE_LOCK(?)',
    'release',
  ]);
});

test('trava ocupada não roda o trabalho', async () => {
  const connection = fakeConnection({ lockFree: false });
  let ran = false;
  const result = await withNamedLock(
    async () => connection as any,
    'teste',
    async () => {
      ran = true;
    },
  );
  assert.deepEqual(result, { acquired: false });
  assert.equal(ran, false);
  assert.equal(connection.calls.at(-1), 'release');
});

test('conexão que caiu é descartada em vez de voltar para a pool', async () => {
  const connection = fakeConnection({ failPing: true });
  await withNamedLock(
    async () => connection as any,
    'teste',
    () => wait(40),
    { keepAliveMs: 10 },
  );
  assert.equal(connection.calls.at(-1), 'destroy');
  assert.ok(!connection.calls.includes('SELECT RELEASE_LOCK(?)'));
});
