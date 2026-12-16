// Cupons, relatórios, indicação e recuperação: regras testadas sem MySQL.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const url = (path: string) => new URL(path, import.meta.url).href;
mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: {
    execute: async () => ({ affectedRows: 0 }),
    queryRows: async () => [],
    queryOne: async () => null,
    withTransaction: async () => {
      throw new Error('banco não disponível no teste');
    },
  },
});

const {
  CupomError,
  createCouponApplier,
  descontoEmCentavos,
  normalizarCodigoCupom,
  codigoCupomValido,
} = await import('../apps/api/src/modules/growth/cupomRules.ts');
const report = await import('../apps/api/src/modules/growth/reportData.ts');
const { createReferralRewards, vencimentoComBonus } = await import(
  '../apps/api/src/modules/growth/referrals.ts'
);
const { createRecoverySequence, RecuperacaoError, mensagensRecuperacao } = await import(
  '../apps/api/src/modules/growth/recovery.ts'
);
const { valoresPorItem } = await import('../apps/api/src/modules/clients/renovacaoConjunta.ts');

const clean = (sql: string) => sql.replace(/\s+/g, ' ').trim();

// ---------- Cupons ----------

test('código do cupom é normalizado e validado', () => {
  assert.equal(normalizarCodigoCupom(' volta 10 '), 'VOLTA10');
  assert.equal(normalizarCodigoCupom('promoção'), 'PROMOCAO');
  assert.ok(codigoCupomValido('VOLTA_10'));
  assert.ok(!codigoCupomValido('AB'));
  assert.ok(!codigoCupomValido('A B C'));
});

test('desconto percentual arredonda e fixo nunca passa do total', () => {
  assert.equal(descontoEmCentavos({ tipo: 'percentual', valor: 10 }, 2999), 300);
  assert.equal(descontoEmCentavos({ tipo: 'fixo', valor: 5 }, 3000), 500);
  assert.equal(descontoEmCentavos({ tipo: 'fixo', valor: 50 }, 3000), 3000);
  assert.equal(descontoEmCentavos({ tipo: 'fixo', valor: -1 }, 3000), 0);
});

function applier(cupom: any, { usados = 0, jaUsou = false, hoje = '2026-12-16' } = {}) {
  return createCouponApplier({
    today: () => hoje,
    queryOne: async (sql: string) => {
      if (sql.includes('FROM cupons')) return cupom;
      if (sql.includes('COUNT(*)')) return { total: usados };
      return jaUsou ? { id: 1 } : null;
    },
  });
}
const base = { id: 4, codigo: 'VOLTA10', tipo: 'percentual', valor: 10, validade: null, limiteUsos: null, usoUnicoCliente: 1, ativo: 1 };
const pedido = { userId: 7, clienteId: 3, codigo: 'volta10', valor: 30 };

test('cupom válido devolve o valor com desconto', async () => {
  assert.deepEqual(await applier(base)(pedido), {
    cupomId: 4,
    codigo: 'VOLTA10',
    valorOriginal: 30,
    desconto: 3,
    valorFinal: 27,
  });
});

test('cupom recusa inexistente, pausado, vencido, esgotado, já usado e abaixo do mínimo', async () => {
  const casos: [any, any, RegExp][] = [
    [null, {}, /inválido/],
    [{ ...base, ativo: 0 }, {}, /inválido/],
    [{ ...base, validade: '2026-12-15' }, {}, /expirou/],
    [{ ...base, limiteUsos: 2 }, { usados: 2 }, /limite/],
    [base, { jaUsou: true }, /já usou/],
    [{ ...base, tipo: 'fixo', valor: 29.5 }, {}, /abaixo/],
  ];
  for (const [cupom, opcoes, mensagem] of casos) {
    await assert.rejects(applier(cupom, opcoes)(pedido), (error: any) => {
      assert.ok(error instanceof CupomError);
      assert.match(error.message, mensagem);
      return true;
    });
  }
  // Válido no último dia e sem limite de uso por cliente.
  assert.equal((await applier({ ...base, validade: '2026-12-16', usoUnicoCliente: 0 }, { jaUsou: true })(pedido)).valorFinal, 27);
});

// ---------- Renovação conjunta com cupom ----------

test('valor pago com desconto é dividido entre as contas e a soma bate', () => {
  const itens = [
    { chave: 'principal', valor: 30 },
    { chave: 'a1', valor: 20 },
  ];
  const valores = valoresPorItem(itens, 1, 45);
  assert.equal(valores.get('principal'), 27);
  assert.equal(valores.get('a1'), 18);
  const tres = valoresPorItem([{ chave: 'x', valor: 10 }, { chave: 'y', valor: 10 }, { chave: 'z', valor: 10 }], 1, 10);
  assert.equal([...tres.values()].reduce((a, b) => a + b, 0), 10);
});

// ---------- Relatórios ----------

test('meses e datas dos relatórios', () => {
  assert.deepEqual(report.ultimosMeses('2026-02-10', 3), ['2025-12', '2026-01', '2026-02']);
  assert.equal(report.ultimoDiaDoMes('2028-02'), '2028-02-29');
  assert.equal(report.mesValido('2027-01', '2026-12-16'), '2026-12');
  assert.equal(report.mesValido('2026-05', '2026-12-16'), '2026-05');
  assert.equal(report.mesValido('lixo', '2026-12-16'), '2026-12');
  assert.equal(report.rotuloMes('2026-03'), 'mar/26');
});

test('resumo mensal preenche meses vazios e calcula margem e ticket', () => {
  const linhas = report.resumoMensal('2026-12-16', [{ mes: '2026-12', vendas: 4, receita: '120.00', custo: '40.00', lucro: '80.00' }], [{ mes: '2026-12', total: 2 }], []);
  assert.equal(linhas.length, 12);
  assert.equal(linhas[0].mes, '2026-01');
  assert.deepEqual(linhas[11], {
    mes: '2026-12', rotulo: 'dez/26', vendas: 4, receita: 120, custo: 40, lucro: 80,
    ticketMedio: 30, margem: 67, clientesNovos: 2, clientesPerdidos: 0,
  });
  assert.equal(linhas[5].receita, 0);
});

test('previsão de caixa separa atrasados e faixas dos próximos 30 dias', () => {
  const previsao = report.previsaoDeCaixa('2026-12-16', [
    { id: 1, nome: 'Ana', vencimento: '2026-12-16', valor: 30 },
    { id: 2, nome: 'Bia', vencimento: '2026-12-22', valor: 25 },
    { id: 3, nome: 'Caio', vencimento: '2026-12-23', valor: 20 },
    { id: 4, nome: 'Duda', vencimento: '2027-01-15', valor: 10 },
    { id: 5, nome: 'Eva', vencimento: '2027-01-16', valor: 99 },
    { id: 6, nome: 'Fred', vencimento: '2026-12-01', valor: 15 },
    { id: 7, nome: 'Gil', vencimento: '2026-10-01', valor: 99 },
    { id: 8, nome: 'Hugo', vencimento: null, valor: 99 },
  ]);
  assert.equal(previsao.total, 85);
  assert.equal(previsao.contas, 4);
  assert.deepEqual(previsao.faixas.map((f) => f.valor), [55, 20, 0, 10]);
  assert.deepEqual(previsao.atraso, { contas: 1, valor: 15 });
  assert.deepEqual(previsao.proximos.map((p) => p.nome), ['Ana', 'Bia']);
});

test('vencidos por faixa e conversão de testes', () => {
  const faixas = report.vencidosPorFaixa('2026-12-16', [
    { vencimento: '2026-12-15', valor: 30 },
    { vencimento: '2026-12-01', valor: 20 },
    { vencimento: '2026-12-16', valor: 99 },
    { vencimento: '2026-01-01', valor: 99 },
  ]);
  assert.deepEqual(faixas.map((f) => f.clientes), [1, 1, 0, 0]);
  const conversao = report.conversaoDeTestes('2026-12-16', [
    { criadoEm: '2026-12-01 10:00:00', convertido: 1 },
    { criadoEm: '2026-12-05 10:00:00', convertido: 0 },
    { criadoEm: '2026-11-05 10:00:00', convertido: 1 },
    { criadoEm: '2025-01-05 10:00:00', convertido: 1 },
  ]);
  assert.equal(conversao.total, 3);
  assert.equal(conversao.convertidos, 2);
  assert.equal(conversao.taxa, 67);
  assert.equal(conversao.meses.at(-1)!.taxa, 50);
});

test('CSV usa ponto e vírgula, vírgula decimal e neutraliza fórmulas', () => {
  const csv = report.transacoesCsv([
    { data: '2026-12-03 10:00:00', clienteNome: '=HYPERLINK("x")', descricao: 'Renovação; mensal', plano: 'Mensal', servidor: 'Alfa', telas: 1, creditos: 1, formaPagamento: 'PIX', valorVenda: 30, custo: 7.5, lucro: 22.5 },
  ]);
  assert.ok(csv.startsWith('﻿Data;Cliente;'));
  assert.ok(csv.endsWith('\r\n'));
  const linha = csv.split('\r\n')[1];
  assert.equal(linha, `03/12/2026;"'=HYPERLINK(""x"")";"Renovação; mensal";Mensal;Alfa;1;1,00;PIX;30,00;7,50;22,50`);
});

// ---------- Indicação ----------

test('bônus conta do vencimento atual ou de hoje se já venceu', () => {
  assert.equal(vencimentoComBonus('2026-12-20', '2026-12-16', 15), '2027-01-04');
  assert.equal(vencimentoComBonus('2026-12-01', '2026-12-16', 15), '2026-12-31');
});

function referralFake(indicador: any, { duplicado = false } = {}) {
  const writes: [string, any][] = [];
  const processar = createReferralRewards({
    ensureSchema: async () => {},
    today: () => '2026-12-16',
    queryRows: async () => [
      { indicadoId: 9, userId: 7, indicadoNome: 'Bia', indicadorId: 3, dias: 15 },
    ],
    withTransaction: async (fn) =>
      fn({
        query: async () => [[indicador]],
        execute: async (sql: string, params: any) => {
          if (duplicado && sql.includes('indicacao_recompensas'))
            throw Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
          writes.push([clean(sql), params]);
          return [{ affectedRows: 1 }];
        },
      }),
  });
  return { processar, writes };
}

test('indicador ativo ganha dias, atividade e aviso', async () => {
  const { processar, writes } = referralFake({ id: 3, nome: 'Ana', vencimento: '2026-12-20', status: 'Ativo', arquivado: 0 });
  assert.equal(await processar(), 1);
  assert.equal(writes.length, 4);
  assert.equal(writes[0][1].dias, 15);
  assert.equal(writes[0][1].novo, '2027-01-04');
  assert.match(writes[1][0], /^UPDATE clientes SET vencimento/);
  assert.equal(writes[1][1].novo, '2027-01-04');
  assert.match(writes[2][1].detalhe, /\+15 dias por indicar Bia/);
  assert.match(writes[3][1].mensagem, /painel do servidor/);
});

test('indicador em teste ou já premiado não ganha bônus', async () => {
  const teste = referralFake({ id: 3, nome: 'Ana', vencimento: '2026-12-20', status: 'Teste', arquivado: 0 });
  assert.equal(await teste.processar(), 0);
  assert.equal(teste.writes.length, 1);
  assert.equal(teste.writes[0][1].dias, 0);
  const dup = referralFake({ id: 3, nome: 'Ana', vencimento: '2026-12-20', status: 'Ativo', arquivado: 0 }, { duplicado: true });
  assert.equal(await dup.processar(), 0);
  assert.equal(dup.writes.length, 0);
});

// ---------- Recuperação ----------

function recoveryFake({ existentes = [] as string[], cupom = null as any, link = true, pix = false } = {}) {
  const writes: [string, any][] = [];
  let id = 100;
  const criar = createRecoverySequence({
    queryOne: (async () => cupom) as any,
    queryRows: (async () => existentes.map((titulo) => ({ titulo }))) as any,
    execute: (async (sql: string, params: any) => {
      writes.push([clean(sql), params]);
      return { insertId: ++id, affectedRows: 1 };
    }) as any,
    pixConfigurado: async () => pix,
    linkConfigurado: async () => link,
  });
  return { criar, writes };
}

test('sequência de recuperação cria três regras pausadas e pula as existentes', async () => {
  const { criar, writes } = recoveryFake({ existentes: ['recuperação 15 dias'] });
  assert.deepEqual(await criar(7, null), { criadas: 2, forma: 'link' });
  const regras = writes.filter(([sql]) => sql.startsWith('INSERT INTO cobrancas'));
  assert.deepEqual(regras.map(([, p]) => p.dias), [7, 30]);
  assert.ok(regras.every(([sql]) => sql.includes("'Vencidos'") && sql.includes("'Inativo', 0")));
  assert.equal(regras[0][1].mensagemId, 101);
});

test('cupom na recuperação exige link de pagamento e entra na mensagem de 15 dias', async () => {
  const cupom = { codigo: 'VOLTA10', tipo: 'percentual', valor: 10 };
  await assert.rejects(recoveryFake({ cupom, link: false }).criar(7, 4), RecuperacaoError);
  await assert.rejects(recoveryFake({ cupom: null }).criar(7, 4), RecuperacaoError);
  const { criar, writes } = recoveryFake({ cupom });
  await criar(7, 4);
  const msg15 = writes.find(([sql, p]) => sql.startsWith('INSERT INTO mensagens') && p.titulo.includes('15'))!;
  assert.match(msg15[1].mensagem, /\*VOLTA10\* \(10% de desconto\)/);
  assert.match(mensagensRecuperacao('pix', null)[7], /\{cobranca_pix\}/);
  assert.doesNotMatch(mensagensRecuperacao('texto', null)[30], /\{link_cliente\}|\{cobranca_pix\}/);
});

// ---------- PIX com cupom ----------

const { createPaymentWorkflow } = await import('../apps/api/src/modules/payments/paymentWorkflow.ts');

function workflow(aplicarCupom: any) {
  const writes: [string, any][] = [];
  const pixPedidos: any[] = [];
  const flow = createPaymentWorkflow({
    execute: async (sql: string, params: any) => {
      writes.push([clean(sql), params]);
      return { insertId: 55 };
    },
    queryOne: async (sql: string) =>
      sql.includes('FROM clientes')
        ? { id: 3, userId: 7, nome: 'Ana', valor: 30, vencimento: '2026-12-20' }
        : null,
    env: { appUrl: 'https://painel.test' },
    configDoProvider: async () => null,
    escolherProvedor: async () => ({ provider: 'fake', credenciais: {} }),
    getProvider: () => ({
      criarPix: async (_cfg: any, pedido: any) => {
        pixPedidos.push(pedido);
        return { id: 'px1', qrText: 'qr', qrBase64: 'b64', status: 'pending' };
      },
    }),
    normalizeStatus: (s: string) => s,
    formatMoney: String,
    formatDateBr: String,
    registrarPagamentoPendente: async () => {},
    enviarConfirmacaoPix: async () => {},
    tokenPagamentoOriginal: async () => null,
    escolhasRenovacao: async () => [
      { selecao: 'principal', label: 'Plano', dados: { versao: 1 }, opcoes: [{ periodos: 1, valor: 30, label: '1 mês' }] },
    ],
    aplicarCupom,
  } as any);
  return { flow, writes, pixPedidos };
}
const token = 'a'.repeat(32);

test('PIX com cupom cobra o valor com desconto e guarda o original', async () => {
  const { flow, writes, pixPedidos } = workflow(applier(base));
  const resposta: any = await flow.create(token, { cupom: 'volta10' });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.data.valorFinal, 27);
  assert.equal(resposta.data.cupom, 'VOLTA10');
  assert.equal(pixPedidos[0].valor, 27);
  const insert = writes.find(([sql]) => sql.startsWith('INSERT INTO pagamentos'))!;
  assert.equal(insert[1].valor, 27);
  assert.equal(insert[1].valorOriginal, 30);
  assert.equal(insert[1].cupomId, 4);
  assert.match(insert[1].descricao, /cupom VOLTA10$/);
});

test('PIX com cupom recusado não gera cobrança; sem cupom segue igual', async () => {
  const recusado = workflow(applier({ ...base, ativo: 0 }));
  const erro: any = await recusado.flow.create(token, { cupom: 'volta10' });
  assert.equal(erro.status, 400);
  assert.match(erro.data.error, /inválido/);
  assert.equal(recusado.pixPedidos.length, 0);
  const semAplicador = workflow(null);
  assert.equal(((await semAplicador.flow.create(token, { cupom: 'X1X' })) as any).status, 400);
  const normal = workflow(null);
  const ok: any = await normal.flow.create(token, {});
  assert.equal(ok.status, 200);
  assert.equal(ok.data.cupom, undefined);
  const insert = normal.writes.find(([sql]) => sql.startsWith('INSERT INTO pagamentos'))!;
  assert.equal(insert[1].valor, 30);
  assert.equal(insert[1].cupomId, null);
  assert.equal(insert[1].valorOriginal, null);
});
