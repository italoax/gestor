import test from 'node:test';
import assert from 'node:assert/strict';
import { pixCheckDelay, pollingPause } from '../apps/web/lib/browser/polling.ts';

test('a consulta do Pix espaça com o tempo', () => {
  assert.equal(pixCheckDelay(0), 5000);
  assert.equal(pixCheckDelay(5 * 60_000), 15_000);
  assert.equal(pixCheckDelay(15 * 60_000), 30_000);
});

test('a pausa só vale para o limite de consultas, entre 1 e 5 minutos', () => {
  const limited = (value?: string) =>
    pollingPause(new Response(null, { status: 429, headers: value ? { 'Retry-After': value } : {} }));
  assert.equal(pollingPause(new Response(null, { status: 200 })), 0);
  assert.equal(pollingPause(new Response(null, { status: 500 })), 0);
  assert.equal(limited(), 60_000);
  assert.equal(limited('5'), 60_000);
  assert.equal(limited('120'), 120_000);
  assert.equal(limited('9999'), 300_000);
});
