// Testes de caracterização do cadastro de clientes (apps/api/src/modules/clients).
// Cada cenário roda o fluxo com um banco falso e grava tudo o que ele fez:
// consultas SQL, débitos de créditos, mensagens enviadas e avisos na tela.
// O retrato fica em tests/snapshots/client-mutations.json. Se uma mudança
// alterar o comportamento de propósito, atualize com:
//   UPDATE_SNAPSHOTS=1 npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createClientMutationWorkflow } from '../apps/api/src/modules/clients/clientMutations.ts';
import { boolField, normalizeDateInput, toNullableString, toNumber } from '../shared/format.ts';
import { CreditosError, consumoRenovacao, lerPlanoAdicional } from '../shared/clients/renewal.ts';

type Handler = [RegExp, (params: Record<string, unknown>) => unknown];
type SendResult = Record<string, unknown> | ((call: number) => Record<string, unknown>);

const sql = (text: string) => text.replace(/\s+/g, ' ').trim();

function setup({ db = [] as Handler[], send = { ok: true, confirmed: true, delivered: true } as SendResult, adicional = null as unknown } = {}) {
  const log: unknown[] = [];
  const answer = (kind: string, text: string, params: Record<string, unknown>) => {
    log.push([kind, sql(text), params]);
    return db.find(([pattern]) => pattern.test(sql(text)))?.[1](params);
  };
  const conn = {
    query: async (text, params) => [(answer('conn.query', text, params) as unknown[]) ?? [], []],
    execute: async (text, params) => [answer('conn.execute', text, params) ?? { affectedRows: 1, insertId: 501 }, []],
  };
  let sends = 0;
  const sendMessage = async (sessao, cliente, mensagem, _x, pix, options?) => {
    sends++;
    log.push(['whatsapp', { sessao, para: cliente.telefone, nome: cliente.nome, mensagem, pix, comConexao: Boolean(options?.connection) }]);
    return typeof send === 'function' ? send(sends) : send;
  };
  const workflow = createClientMutationWorkflow({
    crypto: { randomBytes: (n: number) => Buffer.alloc(n, 7) },
    execute: async (text, params) => answer('execute', text, params) ?? { affectedRows: 1 },
    queryOne: async (text, params) => {
      const rows = answer('queryOne', text, params);
      return (Array.isArray(rows) ? rows[0] : rows) ?? null;
    },
    queryRows: async (text, params) => (answer('queryRows', text, params) as unknown[]) ?? [],
    withTransaction: async (run) => {
      log.push(['transação']);
      try {
        const result = await run(conn);
        log.push(['commit']);
        return result;
      } catch (error) {
        log.push(['rollback']);
        throw error;
      }
    },
    appNowSql: () => '2026-03-10 12:00:00',
    appTodayIso: () => '2026-03-10',
    boolField,
    normalizeDateInput,
    toNullableString,
    toNumber,
    enviarMensagemModelo: sendMessage,
    getPixConfig: async () => ({ pixChave: 'pix@loja', pixNome: 'Loja', pixTipo: 'email' }),
    CreditosError,
    consumoRenovacao,
    debitarCreditos: async (_conn, userId, servidor, consumo) => {
      log.push(['debitar', { userId, servidor, consumo }]);
      return { antes: 50, depois: 50 - consumo };
    },
    verificarCreditosServidor: async (...args) => {
      log.push(['verificarCreditos', args]);
    },
    lerPlanoAdicional,
    renovarPlanosDoCliente: async (userId, clienteId, opcoes) => {
      log.push(['renovarPlanos', { userId, clienteId, ...opcoes, antesDeConfirmar: Boolean(opcoes.antesDeConfirmar) }]);
      const itens = [
        { chave: 'principal', servidor: 'Alpha', plano: 'Mensal', vencimento: '2026-04-10' },
        { chave: 'a1', servidor: 'Beta', plano: 'Mensal', vencimento: '2026-04-10' },
      ];
      const cliente = { id: clienteId, nome: 'Ana', telefone: '+55 11999990000', user: 'ana', senha: 'x', plano_adicional: JSON.stringify({ user: 'ana2' }) };
      if (opcoes.antesDeConfirmar) await opcoes.antesDeConfirmar({ cliente, itens, total: 35 }, conn);
      return { total: 35, duplicado: opcoes.chave === 'repetida' };
    },
    validarPlanoAdicional: async (_body, userId, anterior) => {
      log.push(['validarPlanoAdicional', { userId, anterior }]);
      return adicional;
    },
    recordClientActivity: async (event, connection?) => {
      log.push(['atividade', event, Boolean(connection)]);
    },
  });
  return {
    log,
    run: async (body: Record<string, unknown>, file?) => {
      try {
        return { resultado: await workflow(7, body, file), log };
      } catch (error) {
        return { erro: (error as Error).message, log };
      }
    },
  };
}

// Respostas do banco usadas em vários cenários.
const plano: Handler = [/FROM planos WHERE user_id = :userId AND nome = :nome LIMIT 1/, () => [{ creditoGastos: 2 }]];
const servidorPorPrefixo: Handler[] = [
  [/FROM servidores WHERE user_id = :userId AND nome = :nome LIMIT 1/, () => []],
  [/FROM servidores WHERE user_id = :userId AND nome LIKE :prefix/, () => [{ id: 3, nome: 'UNITV 30 DIAS', valorCred: '4.50' }]],
];
const servidorExato: Handler = [/FROM servidores WHERE user_id = :userId AND nome = :nome LIMIT 1/, () => [{ id: 3, nome: 'Alpha', valorCred: '5' }]];
const clienteNoBanco: Handler[] = [
  [/SELECT id FROM clientes WHERE id = :id AND user_id = :userId FOR UPDATE/, () => [{ id: 42 }]],
  [/SELECT \*, valor_pago AS valorPago/, () => [{ id: 42, nome: 'Ana', telefone: '+55 11999990000', plano: 'Mensal', servidor: 'UNITV 30 DIAS', telas: 1, valorPago: '30', custoPagamento: '9', formaPagamento: 'PIX' }]],
];
const dispositivo: Handler = [/SELECT sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal/, () => [{ sessao: 'loja-principal' }]];
const modelo: Handler = [/FROM mensagens WHERE id = :mensagemId AND user_id = :userId/, ({ mensagemId }) => [{ id: mensagemId, titulo: 'Modelo', mensagem: 'Olá {nome}', mediaTipo: null, mediaPath: null }]];
const clienteWhats: Handler = [/SELECT \* FROM clientes WHERE id = :id AND user_id = :userId LIMIT 1/, () => [{ id: 42, nome: 'Ana', telefone: '+55 11999990000' }]];

const novoCliente = {
  action: 'create_cliente',
  nome: 'Bruno',
  telefone_prefixo: '+55',
  telefone: '(11) 98888-7777',
  vencimento: '10/04/2026',
  plano: 'Mensal',
  servidor: 'Alpha',
  valor: '30',
  telas: '1',
  creditos_gastos: '1',
};
const planosForm = { planos_form: '1', aplicativo: 'IPTV Smarters', dispositivo: 'TV Box' };

const cenarios: Record<string, () => Promise<unknown>> = {
  'apagar cliente': () => setup().run({ action: 'delete_cliente', id: '42' }),
  'arquivar cliente': () => setup().run({ action: 'arquivar_cliente', id: '42' }),
  'desarquivar cliente': () => setup().run({ action: 'desarquivar_cliente', id: '42' }),
  'criar teste': () => setup({ db: [[/FROM servidores WHERE user_id = :userId AND nome = :servidor/, () => [{ nome: 'Alpha' }]]] })
    .run({ action: 'create_teste', nome: 'Caio', telefone: '11977776666', vencimento: '2099-01-01', hora_vencimento: '20:00', servidor: 'Alpha' }),
  'criar teste inválido': () => setup().run({ action: 'create_teste', nome: '', telefone: '1', vencimento: '2099-01-01', hora_vencimento: '20:00' }),

  'renovar planos sem mensagem': () => setup().run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'k1', forma_pagamento: 'PIX', enviar_mensagem_renovacao: '0' }),
  'renovar planos repetido': () => setup().run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'repetida', forma_pagamento: 'PIX' }),
  'renovar planos com mensagem': () => setup({ db: [modelo, dispositivo] })
    .run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'k2', forma_pagamento: 'PIX', enviar_mensagem_renovacao: '1', mensagem_pagamento_id: '9' }),
  'renovar planos sem escolher mensagem': () => setup().run({ action: 'renovar_planos', id: '42', enviar_mensagem_renovacao: '1' }),
  'renovar planos com WhatsApp sem confirmar': () => setup({ db: [modelo, dispositivo], send: { ok: true, confirmed: false } })
    .run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'k3', forma_pagamento: 'PIX', mensagem_pagamento_id: '9' }),
  'renovar planos com WhatsApp falhando': () => setup({ db: [modelo, dispositivo], send: { ok: false, error: 'sem internet' } })
    .run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'k4', forma_pagamento: 'PIX', mensagem_pagamento_id: '9' }),
  'renovar planos sem dispositivo': () => setup({ db: [modelo] })
    .run({ action: 'renovar_planos', id: '42', selecao: 'todos', periodos: '1', chave: 'k5', forma_pagamento: 'PIX', mensagem_pagamento_id: '9' }),

  'pagamento repetido em 30s': () => setup({ db: [[/descricao = 'Renovação' AND created_at >= DATE_SUB\(NOW\(\), INTERVAL 30 SECOND\) ORDER BY/, () => [{ id: 1 }]]] })
    .run({ action: 'add_pagamento', id: '42' }),
  'pagamento com data inválida': () => setup().run({ action: 'add_pagamento', id: '42', vencimento: '31/02/2026' }),
  'pagamento sem plano': () => setup().run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', servidor: 'Alpha' }),
  'pagamento com plano inexistente': () => setup().run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', plano: 'Velho', servidor: 'Alpha', telas: '1', creditos_gastos: '1' }),
  'pagamento com servidor renomeado': () => setup({ db: [plano, ...servidorPorPrefixo, ...clienteNoBanco] })
    .run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', pago_em: '10/03/2026', plano: 'Mensal', servidor: 'UNITV', valor: '30', telas: '2', creditos_gastos: '1', forma_pagamento: 'PIX' }),
  'pagamento com mensagem': () => setup({ db: [plano, servidorExato, ...clienteNoBanco, modelo, dispositivo] })
    .run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', plano: 'Mensal', servidor: 'Alpha', valor: '30', valor_pago: '25', custo_pagamento: '3', telas: '1', creditos_gastos: '3', mensagem_pagamento_id: '9' }),
  'pagamento de cliente que sumiu': () => setup({ db: [plano, servidorExato] })
    .run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', plano: 'Mensal', servidor: 'Alpha', valor: '30', telas: '1', creditos_gastos: '1' }),

  'WhatsApp com dispositivo de outra conta': () => setup().run({ action: 'send_whatsapp', id: '42', dispositivo: 'alheio', mensagem_texto: 'Oi' }),
  'WhatsApp sem dispositivo': () => setup().run({ action: 'send_whatsapp', id: '42', mensagem_texto: 'Oi' }),
  'WhatsApp para cliente inexistente': () => setup({ db: [dispositivo] }).run({ action: 'send_whatsapp', id: '42', mensagem_texto: 'Oi' }),
  'WhatsApp sem texto nem anexo': () => setup({ db: [dispositivo, clienteWhats] }).run({ action: 'send_whatsapp', id: '42' }),
  'WhatsApp com tipo de anexo sem arquivo': () => setup({ db: [dispositivo] }).run({ action: 'send_whatsapp', id: '42', media_tipo: 'image' }),
  'WhatsApp com texto do modelo, entregue': () => setup({ db: [dispositivo, clienteWhats, [/SELECT mensagem FROM mensagens/, () => [{ mensagem: 'Seu plano vence amanhã' }]]] })
    .run({ action: 'send_whatsapp', id: '42', mensagem_id: '9' }),
  'WhatsApp escolhendo dispositivo, não entregue': () => setup({ db: [[/WHERE sessao = :sessao AND user_id = :userId/, () => [{ sessao: 'loja-2' }]], clienteWhats], send: { ok: true, delivered: false, session: 'loja-2', messageId: 'm1' } })
    .run({ action: 'send_whatsapp', id: '42', dispositivo: 'loja-2', mensagem_texto: 'Oi' }),
  'WhatsApp pendente': () => setup({ db: [dispositivo, clienteWhats], send: { ok: false, pending: true } }).run({ action: 'send_whatsapp', id: '42', mensagem_texto: 'Oi' }),
  'WhatsApp com erro': () => setup({ db: [dispositivo, clienteWhats], send: { ok: false, error: 'número inválido' } }).run({ action: 'send_whatsapp', id: '42', mensagem_texto: 'Oi' }),

  'cadastro sem campos obrigatórios': () => setup().run({ ...novoCliente, nome: '' }),
  'cadastro com situação inválida': () => setup().run({ ...novoCliente, status: 'Pausado' }),
  'cadastro com senha longa': () => setup().run({ ...novoCliente, senha: 'x'.repeat(191) }),
  'cadastro com data de pagamento inválida': () => setup().run({ ...novoCliente, pago_em: '99/99/2026' }),
  'cadastro de teste já encerrado': () => setup().run({ ...novoCliente, status: 'Teste', vencimento: '01/01/2020', hora_vencimento: '10:00' }),
  'cadastro de teste sem horário': () => setup().run({ ...novoCliente, status: 'Teste' }),
  'cadastro com valor zero': () => setup().run({ ...novoCliente, ...planosForm, valor: '0' }),
  'cadastro sem aplicativo': () => setup().run({ ...novoCliente, ...planosForm, aplicativo: '' }),
  'cadastro sem dispositivo': () => setup().run({ ...novoCliente, ...planosForm, dispositivo: '' }),
  'cadastro repetido em 15s': () => setup({ db: [[/telefone = :telefone AND created_at >= DATE_SUB/, () => [{ id: 1 }]]] }).run(novoCliente),
  'cadastro sem pagamento': () => setup().run(novoCliente),
  'cadastro com pagamento e custo automático': () => setup({ db: [servidorExato] })
    .run({ ...novoCliente, telefone: '5511988887777', registrar_pagamento: '1', forma_pagamento: 'PIX', creditos_gastos: '2' }),
  'cadastro com segundo servidor': () => setup({
    db: [servidorExato, [/SELECT credito_gastos AS creditoGastos FROM planos WHERE user_id = :userId AND nome = :nome$/, () => [{ creditoGastos: 2 }]], [/SELECT valor_cred FROM servidores/, () => [{ valor_cred: '4' }]]],
    adicional: { id: 'a1', plano: 'Mensal', servidor: 'Beta', telas: 2, valor: 20, user: 'b2' },
  }).run({ ...novoCliente, ...planosForm, registrar_pagamento: '1', pago_em: '09/03/2026' }),
  'cadastro de teste com boas-vindas': () => setup({ db: [dispositivo, modelo] })
    .run({ ...novoCliente, status: 'Teste', vencimento: '01/01/2099', hora_vencimento: '18:30', registrar_pagamento: '1', enviar_boas_vindas: '1', template_boas_vindas: '9' }),
  'boas-vindas sem dispositivo': () => setup({ db: [modelo] }).run({ ...novoCliente, enviar_boas_vindas: 'on', template_boas_vindas: '9' }),
  'boas-vindas com modelo apagado': () => setup({ db: [dispositivo] }).run({ ...novoCliente, enviar_boas_vindas: 'on', template_boas_vindas: '9' }),
  'boas-vindas com falha no envio': () => setup({ db: [dispositivo, modelo], send: { ok: false, error: 'desconectado' } })
    .run({ ...novoCliente, enviar_boas_vindas: 'true', template_boas_vindas: '9' }),
  'boas-vindas com envio lançando erro': () => setup({ db: [dispositivo, modelo], send: () => { throw new Error('timeout'); } })
    .run({ ...novoCliente, enviar_boas_vindas: 'true', template_boas_vindas: '9' }),

  'editar cliente inexistente': () => setup().run({ ...novoCliente, action: 'update_cliente', id: '42' }),
  'editar cliente': () => setup({ db: [[/SELECT plano_adicional FROM clientes/, () => [{ plano_adicional: null }]]] })
    .run({ ...novoCliente, action: 'update_cliente', id: '42', limpar_senha: '1', pontos_fidelidade: '5', valor_pago: '', custo_pagamento: '7' }),
  'editar teste com término passado': () => setup({ db: [[/SELECT plano_adicional FROM clientes/, () => [{ plano_adicional: null }]]] })
    .run({ ...novoCliente, action: 'update_cliente', id: '42', status: 'Teste', vencimento: '01/01/2020', hora_vencimento: '10:00', origem_teste: '1' }),
  'editar com planos do formulário': () => setup({
    db: [[/SELECT plano_adicional FROM clientes/, () => [{ plano_adicional: '{"id":"a1"}' }]]],
    adicional: { id: 'a1', plano: 'Mensal', servidor: 'Beta', telas: 1, valor: 15 },
  }).run({ ...novoCliente, ...planosForm, action: 'update_cliente', id: '42' }),
};

const snapshotFile = new URL('./snapshots/client-mutations.json', import.meta.url);

test('cada ação do cadastro de clientes mantém o comportamento gravado', async (t) => {
  const atual: Record<string, unknown> = {};
  for (const [nome, rodar] of Object.entries(cenarios)) atual[nome] = JSON.parse(JSON.stringify(await rodar()));
  if (process.env.UPDATE_SNAPSHOTS === '1' || !existsSync(snapshotFile)) {
    mkdirSync(new URL('./snapshots/', import.meta.url), { recursive: true });
    writeFileSync(snapshotFile, JSON.stringify(atual, null, 2) + '\n');
    t.diagnostic('Retrato atualizado em tests/snapshots/client-mutations.json');
    return;
  }
  const gravado = JSON.parse(readFileSync(snapshotFile, 'utf8'));
  assert.deepEqual(Object.keys(atual), Object.keys(gravado), 'A lista de cenários mudou: rode UPDATE_SNAPSHOTS=1 npm test.');
  for (const nome of Object.keys(atual)) assert.deepEqual(atual[nome], gravado[nome], `Cenário mudou: ${nome}`);
});

// Regras importantes escritas por extenso, além do retrato.

const avisos = (r: any) => r.resultado?.notices.map((n) => `${n.type}: ${n.message}`);
const passos = (r: any, tipo: string) => r.log.filter((l) => l[0] === tipo);

test('pagamento: usa o servidor renomeado e calcula o custo pelos créditos', async () => {
  const r: any = await cenarios['pagamento com servidor renomeado']();
  // 2 telas × 1 período × 2 créditos do plano = 4 créditos.
  assert.deepEqual(passos(r, 'debitar'), [['debitar', { userId: 7, servidor: 'UNITV 30 DIAS', consumo: 4 }]]);
  const update = r.log.find((l) => /^UPDATE clientes SET pago_em/.test(l[1]));
  assert.equal(update[2].servidorOrNull, 'UNITV 30 DIAS');
  assert.equal(update[2].custoPagamento, 18); // 4,50 × 4
  assert.deepEqual(avisos(r), ['modal-success: Pagamento registrado com sucesso.']);
  assert.ok(r.log.some((l) => l[0] === 'commit'));
});

test('pagamento: se o WhatsApp falhar, nada é salvo', async () => {
  const r: any = await setup({ db: [plano, servidorExato, ...clienteNoBanco, modelo, dispositivo], send: { ok: false } })
    .run({ action: 'add_pagamento', id: '42', vencimento: '10/04/2026', plano: 'Mensal', servidor: 'Alpha', valor: '30', telas: '1', creditos_gastos: '1', mensagem_pagamento_id: '9' });
  assert.ok(r.log.some((l) => l[0] === 'rollback'));
  assert.equal(passos(r, 'verificarCreditos').length, 0);
  assert.match(avisos(r)[0], /^modal-error: Renovação não salva/);
});

test('cadastro: sem registrar pagamento, campos financeiros ficam vazios e nada é debitado', async () => {
  const r: any = await cenarios['cadastro sem pagamento']();
  const insert = r.log.find((l) => /^INSERT INTO clientes/.test(l[1]));
  assert.equal(insert[2].valorPago, null);
  assert.equal(insert[2].pagoEm, null);
  assert.equal(insert[2].telefone, '+55 (11) 98888-7777');
  assert.ok(!r.log.some((l) => /UPDATE servidores SET creditos|INSERT INTO transacoes/.test(String(l[1]))));
});

test('cadastro com dois servidores debita e registra cada um', async () => {
  const r: any = await cenarios['cadastro com segundo servidor']();
  // Segundo servidor: 2 telas × 1 × 2 créditos = 4. Principal: 1 crédito.
  assert.deepEqual(passos(r, 'debitar').map((l) => [l[1].servidor, l[1].consumo]), [['Beta', 4], ['Alpha', 1]]);
  const transacoes = r.log.filter((l) => /^INSERT INTO transacoes/.test(l[1])).map((l) => [l[2].servidor, l[2].custo, l[2].valorVenda]);
  assert.deepEqual(transacoes, [['Beta', 16, 20], ['Alpha', 5, 30]]);
});

test('edição de teste volta para a lista de testes', async () => {
  const r: any = await cenarios['editar teste com término passado']();
  assert.equal(r.resultado.redirect, '/clientes-em-teste');
  assert.deepEqual(avisos(r), ['success: Cliente atualizado.']);
});
