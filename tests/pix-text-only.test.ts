import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  displayPhone,
  listPixTextOnlyEntries,
} from '../apps/api/src/modules/whatsapp/pixTextOnly.ts';

// Banco falso: duas contas, cada uma com um aparelho e seus clientes.
function fakeQuery(sql: string, params?: Record<string, any>) {
  if (sql.includes('FROM whatsapp_devices'))
    return Promise.resolve([
      { userId: 1, aparelho: 'Principal', sessao: 'u1-principal', conta: 'Ana' },
      { userId: 2, aparelho: 'Loja', sessao: 'u2-loja', conta: 'Bruno' },
    ]);
  if (sql.includes('FROM clientes'))
    return Promise.resolve(
      params?.userId === 1
        ? [
            // Cadastrado com o 9; o WhatsApp devolveu o número sem ele.
            { id: 10, nome: 'Tacyara', telefone: '(31) 99999-8888', arquivado: 0 },
            { id: 11, nome: 'Outro', telefone: '11 98888-7777', arquivado: 1 },
          ]
        : [],
    );
  throw new Error(`consulta inesperada: ${sql}`);
}

test('cruza os números da lista com os clientes da conta, com ou sem o nono dígito', async () => {
  const { entries, failures } = await listPixTextOnlyEntries(async (sessao) => {
    if (sessao === 'u2-loja') throw new Error('A API do WhatsApp não respondeu.');
    return ['553199998888@s.whatsapp.net', '5511988887777@s.whatsapp.net', '5521977776666@s.whatsapp.net'];
  }, fakeQuery as any);
  assert.deepEqual(failures, ['Bruno · Loja: A API do WhatsApp não respondeu.']);
  assert.deepEqual(
    entries.map((e) => [e.cliente, e.clienteId, e.arquivado, e.conta, e.userId, e.telefone]),
    [
      ['Tacyara', 10, false, 'Ana', 1, '(31) 9999-8888'],
      ['Outro', 11, true, 'Ana', 1, '(11) 98888-7777'],
      [null, null, false, 'Ana', 1, '(21) 97777-6666'],
    ],
  );
});

test('lista vazia não consulta clientes', async () => {
  const { entries } = await listPixTextOnlyEntries(async () => [], (async (sql: string) => {
    if (sql.includes('FROM clientes')) throw new Error('não deveria consultar');
    return fakeQuery(sql);
  }) as any);
  assert.equal(entries.length, 0);
});

test('formata o telefone para leitura', () => {
  assert.equal(displayPhone('5531999998888'), '(31) 99999-8888');
  assert.equal(displayPhone('14155550100'), '+14155550100');
});

test('telefone digitado vira dígitos com DDI ou é recusado', async () => {
  const { normalizeTypedPhone } = await import('../apps/api/src/modules/whatsapp/pixTextOnly.ts');
  assert.equal(normalizeTypedPhone('(31) 99999-8888'), '5531999998888');
  assert.equal(normalizeTypedPhone('+55 31 9999-8888'), '553199998888');
  assert.equal(normalizeTypedPhone('123'), '');
  assert.equal(normalizeTypedPhone(''), '');
});
