// Aviso de conexões novas com o MySQL (apps/api/src/core/db/poolLifecycle.ts):
// a hospedagem bloqueia o usuário do banco ao passar de 500 por hora.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { warnOnConnectionChurn } from '../apps/api/src/core/db/poolLifecycle.ts';

function setup() {
  const pool = new EventEmitter();
  const warnings: string[] = [];
  let time = 0;
  warnOnConnectionChurn(pool, {
    limit: 10,
    now: () => time,
    warn: (text) => warnings.push(text),
  });
  return {
    warnings,
    open: (count: number) => {
      for (let i = 0; i < count; i++) pool.emit('connection', {});
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test('avisa uma vez ao chegar na metade do limite da hora', () => {
  const pool = setup();
  pool.open(4);
  assert.equal(pool.warnings.length, 0);
  pool.open(1);
  assert.equal(pool.warnings.length, 1);
  assert.match(pool.warnings[0], /5 conexões novas/);
  pool.open(3);
  assert.equal(pool.warnings.length, 1);
});

test('conexões com mais de uma hora deixam de contar', () => {
  const pool = setup();
  pool.open(4);
  pool.advance(3600_000);
  pool.open(4);
  assert.equal(pool.warnings.length, 0);
});

test('volta a avisar na hora seguinte se continuar alto', () => {
  const pool = setup();
  pool.open(5);
  pool.advance(3600_000);
  pool.open(5);
  assert.equal(pool.warnings.length, 2);
});
