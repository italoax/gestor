import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentConfirmationWorkflow } from '../apps/api/src/modules/payments/paymentConfirmation.ts';

class CreditosError extends Error {}

// Monta o fluxo com um banco e renovações falsos, registrando cada chamada.
function setup(pagamento: unknown, opcoes: { renovarPlanos?: () => unknown; renovarCliente?: () => unknown } = {}) {
  const chamadas: string[] = [];
  const confirm = createPaymentConfirmationWorkflow({
    queryOne: async (_sql, params) => {
      chamadas.push(`query:${params.id}:${params.userId}`);
      return pagamento;
    },
    renovarPlanosDoCliente: async (userId, clienteId, extra) => {
      chamadas.push(`planos:${userId}:${clienteId}:${extra.pagamentoId}`);
      return (opcoes.renovarPlanos ?? (() => ({ itens: [{ plano: 'Mensal', vencimento: '2026-04-10', extra: 1 }] })))();
    },
    renovarClienteAutomatico: async (userId, clienteId, ...resto) => {
      chamadas.push(`cliente:${userId}:${clienteId}:${resto.join(',')}`);
      return (opcoes.renovarCliente ?? (() => ({ renovado: true, novoVencimento: '2026-04-10' })))();
    },
    CreditosError,
    sincronizarAlertasCreditos: async (userId) => {
      chamadas.push(`alertas:${userId}`);
    },
  });
  return { confirm, chamadas };
}

test('recusa id de pagamento inválido sem consultar o banco', async () => {
  const { confirm, chamadas } = setup({ clienteId: 1 });
  for (const id of ['abc', '0', '-3', '1.5', String(2 ** 60)])
    assert.equal((await confirm(7, id)).status, 400, id);
  assert.deepEqual(chamadas, []);
});

test('pagamento inexistente ou já renovado devolve 404', async () => {
  const { confirm } = setup(undefined);
  const resultado = await confirm(7, '10');
  assert.equal(resultado.status, 404);
  assert.equal(resultado.data.ok, false);
});

test('pagamento antigo renova o cliente uma vez, ligado ao pagamento', async () => {
  const { confirm, chamadas } = setup({ clienteId: '42', dados: null });
  const resultado = await confirm(7, '10');
  assert.deepEqual(resultado, { kind: 'json', status: 200, data: { ok: true, novoVencimento: '2026-04-10' } });
  assert.deepEqual(chamadas, ['query:10:7', 'cliente:7:42:0,1,,10']);
});

test('renovação recusada devolve 409 com o motivo', async () => {
  const { confirm } = setup({ clienteId: 42, dados: null }, {
    renovarCliente: () => ({ renovado: false, motivo: 'Sem créditos no servidor.' }),
  });
  assert.deepEqual((await confirm(7, '10')).data, { ok: false, error: 'Sem créditos no servidor.' });
});

test('pagamento com planos (versão 1) renova os planos e atualiza alertas', async () => {
  const { confirm, chamadas } = setup({ clienteId: 42, dados: JSON.stringify({ versao: 1 }) });
  const resultado = await confirm(7, '10');
  assert.equal(resultado.status, 200);
  // Só plano e vencimento vão para a resposta.
  assert.deepEqual(resultado.data, { ok: true, vencimentos: [{ plano: 'Mensal', vencimento: '2026-04-10' }] });
  assert.deepEqual(chamadas, ['query:10:7', 'planos:7:42:10', 'alertas:7']);
});

test('falta de créditos na renovação por planos vira 409', async () => {
  const { confirm, chamadas } = setup({ clienteId: 42, dados: JSON.stringify({ versao: 1 }) }, {
    renovarPlanos: () => { throw new CreditosError('Créditos insuficientes.'); },
  });
  const resultado = await confirm(7, '10');
  assert.equal(resultado.status, 409);
  assert.equal(resultado.data.error, 'Créditos insuficientes.');
  assert.ok(!chamadas.includes('alertas:7'));
});

test('outros erros da renovação não são escondidos', async () => {
  const { confirm } = setup({ clienteId: 42, dados: JSON.stringify({ versao: 1 }) }, {
    renovarPlanos: () => { throw new Error('banco fora do ar'); },
  });
  await assert.rejects(confirm(7, '10'), /banco fora do ar/);
});
