import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  agruparAvisosCobranca,
  consultaDestinatariosCobranca,
  contextoAvisoCobranca,
  mensagemCobrancaPorAcesso,
  regraEmMinutos,
  regraPorVencimento,
  selecionarDestinatarios,
} from '../apps/api/src/modules/automation/cobrancaDestinatarios.ts';
import {
  campanhaExpirada,
  campanhaPodeExecutar,
  lerCampanha,
} from '../apps/api/src/modules/automation/campanhas.ts';
import { resumirEnviosCobranca } from '../apps/api/src/modules/automation/cobrancaResumo.ts';

const hoje = '2026-03-10';
// 12h de 10/03/2026 em São Paulo.
const meioDia = new Date('2026-03-10T15:00:00Z');

function consulta(regra: Record<string, unknown>) {
  return consultaDestinatariosCobranca(7, regra, hoje, meioDia);
}
const motivos = (regra: Record<string, unknown>) =>
  consulta(regra).conditions.map((c) => c.reason);

// ---- Quem recebe ----

test('regras por vencimento x regras gerais', () => {
  for (const tipo of ['vencimento', 'vence hoje', 'vencidos', 'fim do teste'])
    assert.equal(regraPorVencimento({ tipo }), true, tipo);
  for (const tipo of ['todos', 'apos cadastro', ' Todos '])
    assert.equal(regraPorVencimento({ tipo }), false, tipo);
});

test('regras contadas em minutos', () => {
  assert.equal(regraEmMinutos({ tipo: 'fim do teste' }), true);
  assert.equal(regraEmMinutos({ tipo: 'vencimento', tipoPeriodo: 'minutos' }), true);
  assert.equal(regraEmMinutos({ tipo: 'vencidos', tipo_periodo: 'Minutos' }), true);
  assert.equal(regraEmMinutos({ tipo: 'vencimento', tipoPeriodo: 'dias' }), false);
  assert.equal(regraEmMinutos({ tipo: 'todos', tipoPeriodo: 'minutos' }), false);
});

test('o dia-alvo do vencimento depende do tipo da regra', () => {
  // DATEDIFF(vencimento, hoje) precisa ser igual a periodoAlvo.
  assert.equal(consulta({ tipo: 'vence hoje', periodo: 5 }).params.periodoAlvo, 0);
  assert.equal(consulta({ tipo: 'vencimento', periodo: 3 }).params.periodoAlvo, 3);
  assert.equal(consulta({ tipo: 'vencimento', periodo: -3 }).params.periodoAlvo, 3);
  assert.equal(consulta({ tipo: 'vencidos', periodo: 2 }).params.periodoAlvo, -2);
  assert.equal(consulta({ tipo: 'vencidos', periodo: -2 }).params.periodoAlvo, -2);
});

test('só clientes ativos e não arquivados, por padrão', () => {
  const { from, conditions } = consulta({ tipo: 'vencimento', periodo: 1 });
  assert.match(from, /user_id = :userId AND status = 'Ativo' AND arquivado = 0/);
  assert.ok(conditions.some((c) => c.dateBased));
});

test('o filtro de arquivados escolhe a base certa', () => {
  assert.ok(motivos({ tipo: 'todos', filtroArquivados: 'arquivado' }).includes('Cliente não arquivado'));
  assert.ok(!motivos({ tipo: 'todos', filtroArquivados: 'todos' }).some((m) => /arquivado/.test(m)));
  assert.ok(motivos({ tipo: 'todos', filtroArquivados: '' }).includes('Cliente arquivado'));
});

test('fim do teste: só clientes em teste e só o acesso principal', () => {
  const { from, params } = consulta({ tipo: 'fim do teste', periodo: 30 });
  assert.match(from, /status = 'Teste'/);
  assert.match(from, /acessoChave = 'principal'/);
  assert.equal(params.periodoMinutos, 30);
  // Hoje: compara com a hora atual de São Paulo.
  assert.equal(params.agora, '2026-03-10 12:00:00');
});

test('regra em minutos de outro dia usa o fim desse dia', () => {
  const { params } = consultaDestinatariosCobranca(7, { tipo: 'vencimento', tipoPeriodo: 'minutos', periodo: 60 }, '2026-03-09', meioDia);
  assert.equal(params.agora, '2026-03-09 23:59:59');
});

test('após cadastro conta os dias desde o cadastro', () => {
  const { params } = consulta({ tipo: 'apos cadastro', periodo: 2 });
  assert.equal(params.periodoCadastro, 2);
  assert.equal(params.periodoAlvo, undefined);
});

test('filtros de servidor, plano e campanha entram como parâmetros', () => {
  const campanhaConfig = { versao: 1, modo: 'semanal', mensagem: 'Oi', clientesIds: [5, 9] };
  const { from, params } = consulta({ tipo: 'todos', filtroServidor: "X'; DROP", filtroPlano: 'Mensal', campanhaConfig });
  // Os valores vão em parâmetros, nunca colados no SQL.
  assert.ok(!from.includes('DROP'));
  assert.equal(params.filtroServidor, "X'; DROP");
  assert.equal(params.filtroPlano, 'Mensal');
  assert.match(from, /id IN \(:campanhaCliente0,:campanhaCliente1\)/);
  assert.equal(params.campanhaCliente1, 9);
});

// ---- Um aviso por cliente ----

const acessos = [
  { id: 1, vencimento: '2026-03-12', servidor: 'Alpha', plano: 'Mensal', valor: '19.90', user: 'ana1', senha: 's1' },
  { id: 1, vencimento: '2026-03-12', servidor: 'Beta', plano: 'Mensal', valor: '15.10', user: 'ana2', senha: 's2' },
  { id: 1, vencimento: '2026-03-20', servidor: 'Gama', plano: 'Anual', valor: '100', user: 'ana3', senha: 's3' },
  { id: 2, vencimento: '2026-03-12', servidor: 'Alpha', plano: 'Mensal', valor: '25', user: 'bruno', senha: 's4' },
];

test('campanhas gerais mandam uma mensagem por cadastro', () => {
  assert.deepEqual(selecionarDestinatarios(acessos, { tipo: 'todos' }).map((r) => r.id), [1, 2]);
  assert.equal(selecionarDestinatarios(acessos, { tipo: 'vencimento' }).length, 4);
});

test('avisos de vencimento juntam os acessos que vencem no mesmo dia', () => {
  const avisos = agruparAvisosCobranca(acessos, { tipo: 'vencimento' });
  assert.deepEqual(avisos.map((a) => [a.id, a.vencimento, a.acessosCobranca.length]), [
    [1, '2026-03-12', 2],
    [1, '2026-03-20', 1],
    [2, '2026-03-12', 1],
  ]);
  const juntos = avisos[0];
  assert.equal(juntos.servidor, 'Alpha + Beta');
  assert.equal(juntos.plano, 'Mensal');
  // Com as duas contas juntas, a mensagem não leva usuário de nenhuma.
  assert.equal(juntos.user, '');
  // Somado em centavos: 19,90 + 15,10 = 35,00 exatos.
  assert.equal(juntos.valor, 35);
  // Com vários acessos, nenhuma senha vai na mensagem.
  assert.equal(juntos.senha, null);
});

test('com um acesso só, o aviso mantém os dados do acesso', () => {
  assert.deepEqual(contextoAvisoCobranca([acessos[3]]), acessos[3]);
});

test('{resumo_acessos} lista cada servidor e o total', () => {
  const [juntos] = agruparAvisosCobranca(acessos, { tipo: 'vencimento' });
  const texto = mensagemCobrancaPorAcesso('Olá!\n{resumo_acessos}', juntos);
  assert.equal(texto, 'Olá!\nOs dois servidores abaixo vencem em {vencimento}:\nAlpha — R$19,90\nBeta — R$15,10\nTotal: R$35,00');
  assert.equal(mensagemCobrancaPorAcesso('Sem resumo', juntos), 'Sem resumo');
});

// ---- Campanhas ----

const campanhaBase = { versao: 1, modo: 'unico', mensagem: 'Promoção', data: '15/03/2026', clientesIds: [3, 3, 4] };

test('lerCampanha normaliza a data e remove clientes repetidos', () => {
  assert.equal(lerCampanha(null), null);
  const campanha = lerCampanha(JSON.stringify(campanhaBase));
  assert.equal(campanha.data, '2026-03-15');
  assert.deepEqual(campanha.clientesIds, [3, 4]);
});

test('lerCampanha recusa configurações inválidas', () => {
  for (const errado of [
    { ...campanhaBase, versao: 2 },
    { ...campanhaBase, modo: 'diario' },
    { ...campanhaBase, mensagem: '   ' },
    { ...campanhaBase, clientesIds: [] },
    { ...campanhaBase, clientesIds: [1, -2] },
    { ...campanhaBase, data: '31/02/2026' },
    { ...campanhaBase, chave: 'não-é-uuid' },
  ])
    assert.throws(() => lerCampanha(errado), /inválida/, JSON.stringify(errado));
});

test('campanha única só sai no dia e a partir do horário marcado', () => {
  const campanha = lerCampanha(campanhaBase);
  assert.equal(campanhaPodeExecutar(campanha, '2026-03-14', '23:00', '09:00'), false);
  assert.equal(campanhaPodeExecutar(campanha, '2026-03-15', '08:59', '09:00'), false);
  assert.equal(campanhaPodeExecutar(campanha, '2026-03-15', '09:00', '09:00'), true);
  // Se o servidor ficou fora do ar no dia, sai no dia seguinte.
  assert.equal(campanhaPodeExecutar(campanha, '2026-03-16', '07:00', '09:00'), true);
});

test('campanha única expira depois de 3 meses', () => {
  const campanha = lerCampanha(campanhaBase);
  assert.equal(campanhaExpirada(campanha, '2026-06-15'), false);
  assert.equal(campanhaExpirada(campanha, '2026-06-16'), true);
  assert.equal(campanhaPodeExecutar(campanha, '2026-06-16', '10:00', '09:00'), false);
  const semanal = lerCampanha({ ...campanhaBase, modo: 'semanal' });
  assert.equal(campanhaExpirada(semanal, '2030-01-01'), false);
});

// ---- Resumo do dia ----

test('resumo do envio de hoje', () => {
  const enviado = { acessos: 2, enviados: 2 };
  const pendente = { acessos: 1, enviados: 0 };
  assert.equal(resumirEnviosCobranca([]).estado, 'vazio');
  assert.equal(resumirEnviosCobranca([enviado, enviado]).rotulo, 'Enviado hoje');
  const parcial = resumirEnviosCobranca([enviado, pendente]);
  assert.equal(parcial.estado, 'parcial');
  assert.equal(parcial.detalhe, '1 enviado · 1 pendente');
  // Um cliente com 1 de 2 acessos enviados ainda não conta como enviado.
  assert.equal(resumirEnviosCobranca([{ acessos: 2, enviados: 1 }]).enviados, 0);
});

test('problemas no envio têm prioridade no resumo', () => {
  const linhas = [
    { acessos: 1, enviados: 1 },
    { acessos: 1, enviados: 0, emEnvio: 1 },
    { acessos: 1, enviados: 0, falhas: 1 },
  ];
  assert.equal(resumirEnviosCobranca(linhas).rotulo, 'Falha no envio');
  assert.equal(resumirEnviosCobranca([...linhas, { acessos: 1, semConfirmacao: 1 }]).rotulo, 'Sem confirmação');
  assert.equal(resumirEnviosCobranca(linhas.slice(0, 2)).rotulo, 'Envio em andamento');
});
