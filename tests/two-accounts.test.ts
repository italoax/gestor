import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyClientFilters,
  matchesClientFilters,
} from '../shared/clients/filters.ts';
import { rotuloConta } from '../apps/api/src/modules/dashboard/dashboardContas.ts';

const today = '2026-12-08';
// Conta 1 em dia (25/12), conta 2 vencida (03/12), como no caso do Lucimar.
const lucimar = {
  nome: 'Lucimar',
  status: 'Ativo',
  vencimento: '2026-12-25',
  servidor: 'UNITV',
  plano: 'Mensal',
  adicional: { servidor: 'UNITV', plano: 'Mensal', vencimento: '2026-12-03' },
};
const filtro = (changes: Partial<typeof emptyClientFilters>) => ({
  ...emptyClientFilters,
  ...changes,
});

test('cliente com uma conta vencida aparece em Vencidos e não em Ativos', () => {
  assert.equal(matchesClientFilters(lucimar, filtro({ situacao: 'vencidos' }), today), true);
  assert.equal(matchesClientFilters(lucimar, filtro({ situacao: 'ativos' }), today), false);
});

test('cliente com uma conta só continua como antes', () => {
  const { adicional: _adicional, ...umaConta } = lucimar;
  assert.equal(matchesClientFilters(umaConta, filtro({ situacao: 'ativos' }), today), true);
  assert.equal(matchesClientFilters(umaConta, filtro({ situacao: 'vencidos' }), today), false);
});

test('filtros de data olham o vencimento das duas contas', () => {
  const venceHoje = { ...lucimar, adicional: { ...lucimar.adicional, vencimento: today } };
  assert.equal(matchesClientFilters(venceHoje, filtro({ vencimento: 'hoje' }), today), true);
  assert.equal(matchesClientFilters(lucimar, filtro({ vencimento: 'hoje' }), today), false);
  assert.equal(
    matchesClientFilters(lucimar, filtro({ vencimento: 'periodo', de: '2026-12-01', ate: '2026-12-05' }), today),
    true,
  );
});

test('nome da conta no dashboard', () => {
  assert.equal(rotuloConta({ duasContas: 0, servidor: 'UNITV', conta: 1 }), null);
  assert.equal(
    rotuloConta({ duasContas: 1, mesmoServidor: 1, servidor: 'UNITV', conta: 2 }),
    'UNITV · conta 2',
  );
  assert.equal(
    rotuloConta({ duasContas: 1, mesmoServidor: 0, servidor: 'GENIAL', conta: 2 }),
    'GENIAL',
  );
});
