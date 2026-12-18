import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutomationPreview } from '../apps/api/src/modules/automation/automationPreview.ts';

const regra = {
  id: 7,
  titulo: 'Vence hoje',
  tipo: 'Vence hoje',
  periodo: 0,
  status: 'Ativo',
  automatica: 1,
  horaEnvio: '09:00:00',
  mensagem: 'Olá {nome}',
};

function montar() {
  const consultas: { sql: string; params: any }[] = [];
  const preview = createAutomationPreview({
    queryOne: async (sql, params) => {
      consultas.push({ sql, params: { ...params } });
      return sql.includes('FROM cobrancas c') ? regra : { total: 1, elegiveis: 1 };
    },
    queryRows: async (sql, params) => {
      consultas.push({ sql, params: { ...params } });
      return sql.startsWith('SELECT id,nome')
        ? [{ id: 42, nome: 'Ana', disponivel: 1 }]
        : [{ id: 42, nome: 'Ana', telefone: '31999999999', acessoChave: 'principal', motivo: '' }];
    },
    appTodayIso: () => '2026-12-18',
    renderMessage: (texto, contexto) => texto.replace('{nome}', contexto.nome),
    getPixConfig: async () => null,
  });
  return { consultas, preview };
}

test('a prévia de um cliente pendente consulta só esse cliente', async () => {
  const { consultas, preview } = montar();
  const result = await preview(1, { id: '7', cliente_id: '42' });
  assert.equal(result.clientes[0].mensagens[0].texto, 'Olá Ana');
  for (const { sql, params } of consultas.slice(1)) {
    assert.match(sql, /user_id=:userId AND id=:previewCliente/);
    assert.equal(params.previewCliente, 42);
    assert.equal(params.userId, 1);
  }
});

test('sem cliente informado a prévia continua mostrando a regra inteira', async () => {
  const { consultas, preview } = montar();
  await preview(1, { id: '7' });
  for (const { sql, params } of consultas.slice(1)) {
    assert.doesNotMatch(sql, /previewCliente\b/);
    assert.ok(!('previewCliente' in params));
  }
});

test('recusa cliente inválido na prévia', async () => {
  const { preview } = montar();
  await assert.rejects(preview(1, { id: '7', cliente_id: 'abc' }), /Cliente inválido/);
});
