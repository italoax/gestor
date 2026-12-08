import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMoney,
  normalizeDateInput,
  statusByVencimento,
  statusUrgency,
} from '../shared/format.ts';

// 12h em São Paulo (15h UTC) de 10/03/2026.
const meioDia = new Date('2026-03-10T15:00:00Z');
// 22h em São Paulo de 10/03/2026, já 11/03 em UTC.
const noite = new Date('2026-03-11T01:00:00Z');

test('formatMoney usa o formato brasileiro', () => {
  assert.equal(formatMoney(35), 'R$35,00');
  assert.equal(formatMoney('1234.5'), 'R$1.234,50');
  assert.equal(formatMoney(null), 'R$0,00');
});

test('normalizeDateInput aceita ISO e dd/mm/aaaa válidos', () => {
  assert.equal(normalizeDateInput('2026-03-10'), '2026-03-10');
  assert.equal(normalizeDateInput('10/03/2026'), '2026-03-10');
  assert.equal(normalizeDateInput('10/03/26'), '2026-03-10');
});

test('normalizeDateInput recusa datas que não existem', () => {
  assert.equal(normalizeDateInput('31/02/2026'), '');
  assert.equal(normalizeDateInput('2026-13-01'), '');
  assert.equal(normalizeDateInput('29/02/2026'), '');
  assert.equal(normalizeDateInput('29/02/2028'), '2028-02-29');
  assert.equal(normalizeDateInput('amanhã'), '');
});

test('statusByVencimento conta os dias até o vencimento', () => {
  assert.equal(statusByVencimento('ativo', '2026-03-09', meioDia).label, 'Vencido');
  assert.equal(statusByVencimento('ativo', '2026-03-10', meioDia).label, 'Vence hoje');
  assert.equal(statusByVencimento('ativo', '2026-03-11', meioDia).label, 'Vence amanhã');
  assert.equal(statusByVencimento('ativo', '2026-03-13', meioDia).label, '3 dias pra vencer');
  assert.equal(statusByVencimento('ativo', '2026-03-14', meioDia).label, 'Ativo');
});

test('statusByVencimento usa o dia de São Paulo, não o de UTC', () => {
  // Às 22h de SP o servidor em UTC já está no dia seguinte.
  assert.equal(statusByVencimento('ativo', '2026-03-10', noite).label, 'Vence hoje');
  assert.equal(statusByVencimento('ativo', '2026-03-11', noite).label, 'Vence amanhã');
});

test('statusByVencimento trata inativo, sem data e teste', () => {
  assert.equal(statusByVencimento('inativo', '2026-01-01', meioDia).type, 'inativo');
  assert.equal(statusByVencimento('ativo', null, meioDia).label, 'Ativo');
  // Teste termina no horário informado, no fuso de SP.
  assert.equal(statusByVencimento('teste', '2026-03-10', meioDia, '11:59').label, 'Teste encerrado');
  assert.equal(statusByVencimento('teste', '2026-03-10', meioDia, '12:01').label, 'Em teste');
});

test('statusUrgency ordena do mais vencido ao menos urgente', () => {
  const ordem = ['2026-03-01', '2026-03-09', '2026-03-10', '2026-03-20']
    .map((data) => statusUrgency('ativo', data, meioDia) + 0); // + 0 troca -0 por 0
  assert.deepEqual(ordem, [9, 1, 0, -10]);
  assert.ok(statusUrgency('inativo', '2026-01-01', meioDia) < statusUrgency('ativo', null, meioDia));
});
