import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { clientListing } from '../../src/services/clients/clientListing.ts';
import { clientListPageUrl } from '../../src/shared/clientListQuery.ts';
import { consultaDestinatariosCobranca, consultaReservaTesteAnterior, regraEmMinutos } from '../../src/services/automation/cobrancaDestinatarios.ts';
import { createClientMutationWorkflow } from '../../src/services/clients/clientMutations.ts';
import { appNowSql, appTodayIso } from '../../src/services/shared/dates.ts';
import { boolField, normalizeDateInput, statusByVencimento, toNullableString, toNumber } from '../../src/services/shared/format.ts';
import { montarMensagem } from '../../src/services/whatsapp/whatsapp.ts';
import { db, queryRows } from '../../src/db/mysql.ts';

// Os SELECTs usam apenas dados sintéticos em uma CTE. Nenhuma tabela é alterada.
const fixtures = [
  { id: 1, status: 'Teste', plano_adicional: JSON.stringify({ id: 'extra', vencimento: '2026-11-12', valor: 10, plano: 'Plano', servidor: 'Servidor' }) },
  { id: 2, status: 'Teste', hora_vencimento: '18:00' },
  { id: 3, status: 'Ativo' },
  { id: 4, status: 'Teste', arquivado: 1 },
  { id: 5, status: 'Teste', user_id: 2 },
  { id: 6, status: 'Inativo' },
  { id: 7, status: 'Teste', vencimento: '2026-11-13', hora_vencimento: '00:15' },
].map((item) => ({
  user_id: 1, nome: 'Cliente', telefone: '+55 11999990000', vencimento: '2026-11-12',
  hora_vencimento: '14:00', valor: 30, plano: 'Plano', servidor: 'Servidor', user: 'usuario',
  senha: null, pagamento_token: null, pagamento_curto: null, arquivado: 0,
  created_at: '2026-11-12 12:00:00', plano_adicional: null, ...item,
}));
const fixtureParams: Record<string, unknown> = {};
const cte = 'WITH clientes AS (' + fixtures.map((row, index) =>
  'SELECT ' + Object.entries(row).map(([column, value]) => {
    const key = `fixture_${index}_${column}`;
    fixtureParams[key] = value;
    return `:${key} AS ${column}`;
  }).join(', '),
).join(' UNION ALL ') + ') ';
const rule = { tipo: 'Fim do teste', tipoPeriodo: 'Minutos', periodo: 30 };
async function eligible(time: string, currentRule = rule) {
  const now = new Date(time);
  const query = consultaDestinatariosCobranca(1, currentRule, appTodayIso(now), now);
  const rows = await queryRows(cte + `SELECT id, acessoChave ${query.from} ORDER BY id`, { ...fixtureParams, ...query.params });
  return rows.map((row) => `${row.id}/${row.acessoChave}`);
}

try {
  assert.equal(regraEmMinutos(rule), true);
  assert.deepEqual(await eligible('2026-11-12T13:29:59-03:00'), []);
  assert.deepEqual(await eligible('2026-11-12T13:30:00-03:00'), ['1/principal']);
  assert.deepEqual(await eligible('2026-11-12T13:59:59-03:00'), ['1/principal']);
  assert.deepEqual(await eligible('2026-11-12T14:00:00-03:00'), []);
  assert.deepEqual(await eligible('2026-11-12T23:50:00-03:00'), ['7/principal']);
  assert.deepEqual(await eligible('2026-11-13T00:01:00-03:00'), ['7/principal']);
  assert.deepEqual(await eligible('2026-11-13T00:15:00-03:00'), []);
  assert.deepEqual(await eligible('2026-11-12T13:30:00-03:00', { tipo: 'Vencimento', tipoPeriodo: 'Minutos', periodo: 30 }), ['3/principal']);
  console.log('OK: janela em minutos, virada do dia, expiração e isolamento entre contas, acessos e clientes pagantes.');
  const reservation = consultaReservaTesteAnterior({ id: 10, periodo: 30 }, { id: 7, vencimento: '2026-11-13', horaVencimento: '00:15' });
  const historyCte = `WITH cobrancas_envios AS (SELECT 1 AS id, 10 AS cobranca_id,
    7 AS cliente_id, 'principal' AS acesso_chave, :previousStatus AS status, '2026-11-12' AS data_envio) `;
  for (const previousStatus of ['enviado', 'pendente', 'incerto']) {
    const blocked = await queryRows(historyCte + reservation.sql, { ...reservation.params, previousStatus });
    assert.equal(blocked.length, 1);
  }
  assert.equal((await queryRows(historyCte + reservation.sql, { ...reservation.params, previousStatus: 'nao_enviado' })).length, 0);
  assert.equal((await queryRows(historyCte + reservation.sql, { ...reservation.params, ruleId: 11, previousStatus: 'enviado' })).length, 0);
  console.log('OK: reservas confirmadas, pendentes ou incertas impedem repetição ao virar o dia; falhas seguras permitem nova tentativa.');

  const listingNow = new Date('2026-11-12T14:00:00-03:00');
  async function listed(input: Record<string, string>) {
    const listing = clientListing(1, false, input, '2026-11-12', listingNow);
    const rows = await queryRows(cte + `SELECT c.id FROM clientes c WHERE ${listing.where} ORDER BY c.id`, { ...fixtureParams, ...listing.params });
    return rows.map((row) => row.id);
  }
  assert.deepEqual(await listed({}), [3, 6]);
  assert.deepEqual(await listed({ testes: '1' }), [1, 2, 7]);
  assert.deepEqual(await listed({ testes: '1', situacao: 'vencidos' }), [1]);
  assert.deepEqual(await listed({ testes: '1', situacao: 'ativos' }), [2, 7]);
  assert.match(clientListPageUrl('testes=1', 2), /^\/clientes-em-teste\?/);
  assert.equal(statusByVencimento('Teste', '2026-11-12', listingNow, '14:00').label, 'Teste encerrado');
  assert.equal(montarMensagem('Termina às {hora_vencimento}', { horaVencimento: '14:00:00' }), 'Termina às 14:00');
  console.log('OK: listagens separadas, filtros pelo horário, paginação e variável de mensagem.');

  const writes: { sql: string; params: any }[] = [];
  class WorkflowError extends Error {}
  const execute = async (sql, params) => {
    writes.push({ sql, params });
    return { insertId: 99, affectedRows: 1 };
  };
  const mutate = createClientMutationWorkflow({
    crypto, execute, queryOne: async (sql, params) => sql.startsWith('SELECT nome FROM servidores') && params.userId === 1 && params.servidor === 'Servidor'
      ? { nome: 'Servidor' } : null, queryRows: async () => [],
    withTransaction: async (fn) => fn({ execute: async (sql, params) => [await execute(sql, params)] }),
    appNowSql, appTodayIso, boolField, normalizeDateInput, toNullableString, toNumber,
    enviarMensagemModelo: async () => { throw new Error('Envio inesperado no teste'); },
    getPixConfig: async () => ({}), CreditosError: WorkflowError,
    consumoRenovacao: () => { throw new Error('Consumo inesperado no teste'); },
    debitarCreditos: async () => { throw new Error('Débito inesperado no teste'); },
    verificarCreditosServidor: async () => {}, lerPlanoAdicional: () => null,
    renovarPlanosDoCliente: async () => {}, validarPlanoAdicional: async () => null,
  });
  const body = { action: 'create_cliente', origem_teste: '1', status: 'Teste', nome: 'Teste sintético',
    telefone: '11999990000', vencimento: '2099-11-12', hora_vencimento: '14:00', plano: 'Plano',
    servidor: 'Servidor', aplicativo: 'App', planos_form: '1', valor: '0', telas: '1', registrar_pagamento: '1' };
  const saved = await mutate(1, body);
  assert.equal(saved.redirect, '/clientes-em-teste');
  assert.equal(writes.length, 1);
  assert.match(writes[0].sql, /INSERT INTO clientes/);
  assert.equal(writes[0].params.status, 'Teste');
  assert.equal(writes[0].params.valor, 0);
  assert.equal(writes[0].params.valorPago, null);
  assert.equal(writes[0].params.pagoEm, null);
  writes.length = 0;
  const invalid = await mutate(1, { ...body, hora_vencimento: '25:00' });
  assert.equal(writes.length, 0);
  assert(invalid.notices.some((notice) => notice.type === 'modal-error'));
  await mutate(1, { ...body, vencimento: '2020-01-01' });
  assert.equal(writes.length, 0);
  console.log('OK: cadastro gratuito sem transação, débito, mensagem ou regra automática; término inválido rejeitado.');
  const testBody = { action: 'create_teste', origem_teste: '1', nome: ' Novo teste ', telefone: '(11) 99999-0000',
    servidor: 'Servidor', vencimento: '2099-11-12', hora_vencimento: '14:00', user: 'teste-acesso',
    observacoes: 'Teste em uma TV',
    // Um navegador adulterado não transforma o teste em cobrança ou envio.
    status: 'Ativo', plano: 'Plano pago', valor: '999', registrar_pagamento: '1', enviar_boas_vindas: '1' };
  const ownTest = await mutate(1, testBody);
  assert.equal(ownTest.redirect, '/clientes-em-teste');
  assert(ownTest.notices.some((notice) => notice.message === 'Teste criado.'));
  assert.equal(writes.length, 1);
  assert.match(writes[0].sql, /INSERT INTO clientes/);
  assert.equal(writes[0].params.nome, 'Novo teste');
  assert.equal(writes[0].params.telefone, '+5511999990000');
  assert.equal(writes[0].params.aplicativo, null);
  assert.equal(writes[0].params.dispositivo, null);
  assert(!Object.hasOwn(writes[0].params, 'valor'));
  assert(!Object.hasOwn(writes[0].params, 'plano'));
  writes.length = 0;
  const foreignServer = await mutate(2, testBody);
  assert(foreignServer.notices.some((notice) => notice.type === 'modal-error'));
  await mutate(1, { ...testBody, telefone: 'inválido' });
  await mutate(1, { ...testBody, hora_vencimento: '25:00' });
  await mutate(1, { ...testBody, vencimento: '2020-01-01' });
  assert.equal(writes.length, 0);
  console.log('OK: cadastro próprio de teste sem plano pago nem aplicativo obrigatório; cobrança ignorada, telefone e servidor validados.');
} finally {
  await db.end();
}
