// Limpeza diária de registros temporários: banco trocado por um falso.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

mock.module(new URL('../apps/api/src/core/db/mysql.ts', import.meta.url).href, {
  namedExports: { execute: async () => ({ affectedRows: 0 }) },
});
const { createDataRetention, REGRAS_RETENCAO } = await import('../apps/api/src/modules/monitoring/dataRetention.ts');

test('apaga em lotes até acabar e informa o total de cada regra', async () => {
  const lotes = [1000, 1000, 3];
  const limpos: [string, number][] = [];
  const retention = createDataRetention({
    regras: [{ nome: 'a', sql: 'DELETE a' }, { nome: 'b', sql: 'DELETE b' }],
    execute: async (sql: string) => ({ affectedRows: sql === 'DELETE a' ? lotes.shift() ?? 0 : 0 }),
    onCleanup: (nome: string, n: number) => limpos.push([nome, n]),
  });
  await retention.check();
  assert.deepEqual(limpos, [['a', 2003]]);
});

test('tabela inexistente é ignorada; outro erro é avisado e as demais regras seguem', async () => {
  const erros: unknown[] = [];
  const executadas: string[] = [];
  const retention = createDataRetention({
    regras: [{ nome: 'x', sql: 'X' }, { nome: 'y', sql: 'Y' }, { nome: 'z', sql: 'Z' }],
    execute: async (sql: string) => {
      executadas.push(sql);
      if (sql === 'X') throw Object.assign(new Error('sem tabela'), { code: 'ER_NO_SUCH_TABLE' });
      if (sql === 'Y') throw new Error('falhou');
      return { affectedRows: 0 };
    },
    onError: (error: unknown) => erros.push(error),
  });
  await retention.check();
  assert.deepEqual(executadas, ['X', 'Y', 'Z']);
  assert.equal(erros.length, 1);
});

test('regras nunca tocam em dados de clientes ou dinheiro', () => {
  for (const regra of REGRAS_RETENCAO) {
    assert.match(regra.sql, /^DELETE FROM (security_events|notificacoes|automation_incidents|password_resets|whatsapp_auto_replies) WHERE .+ LIMIT 1000$/);
  }
});
