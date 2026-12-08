// Testes de caracterização do agendador de cobranças
// (apps/api/src/modules/automation/cobrancasScheduler.ts).
// O banco, o WhatsApp, o relógio e as pausas são trocados por versões falsas
// (mock.module) e cada cenário grava tudo o que o agendador fez em
// tests/snapshots/cobrancas-scheduler.json. Atualize de propósito com:
//   UPDATE_SNAPSHOTS=1 npm test
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

type Handler = [RegExp, (params: Record<string, any>, call: number) => unknown];
const sql = (text: string) => text.replace(/\s+/g, ' ').trim();

// Estado do cenário em andamento; os módulos falsos leem daqui.
let db: Handler[] = [];
let log: unknown[] = [];
let calls = new Map<RegExp, number>();
let conexao = { connected: true } as Record<string, unknown>;
let envios: (n: number) => Record<string, unknown> = () => ({ ok: true });
let enviados = 0;

function answer(kind: string, text: string, params: Record<string, any> = {}) {
  log.push([kind, sql(text), params]);
  const handler = db.find(([pattern]) => pattern.test(sql(text)));
  if (!handler) return undefined;
  const n = (calls.get(handler[0]) ?? 0) + 1;
  calls.set(handler[0], n);
  const value = handler[1](params, n);
  if (value instanceof Error) throw value;
  return value;
}
const url = (path: string) => new URL(path, import.meta.url).href;

mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: {
    queryRows: async (text, params) => (answer('queryRows', text, params) as unknown[]) ?? [],
    queryOne: async (text, params) => {
      const rows = answer('queryOne', text, params);
      return (Array.isArray(rows) ? rows[0] : rows) ?? null;
    },
    execute: async (text, params) => answer('execute', text, params) ?? { affectedRows: 1, insertId: 900 },
    withTransaction: async (run) => {
      log.push(['transação']);
      const conn = {
        query: async (text, params) => [(answer('conn.query', text, params) as unknown[]) ?? [], []],
        execute: async (text, params) => [answer('conn.execute', text, params) ?? { affectedRows: 1, insertId: 901 }, []],
      };
      const result = await run(conn);
      log.push(['commit']);
      return result;
    },
  },
});
mock.module(url('../apps/api/src/core/config/env.ts'), {
  namedExports: { env: { whatsapp: { sendMinDelaySec: 3, sendMaxDelaySec: 7, sessionApiUrl: '' } } },
});
mock.module(url('../apps/api/src/core/security/automationPolicy.ts'), {
  namedExports: { automationsEnabled: () => true },
});
mock.module(url('../apps/api/src/core/lib/logger.ts'), {
  namedExports: {
    createLogger: () => ({
      debug() {},
      info() {},
      warn: (msg) => log.push(['log.warn', msg]),
      error: (msg) => log.push(['log.error', msg]),
    }),
  },
});
mock.module(url('../apps/api/src/modules/whatsapp/whatsapp.ts'), {
  namedExports: {
    aguardarSessaoConectada: async (sessao) => (log.push(['aguardarSessao', sessao]), conexao),
    verificarConexaoSessao: async (sessao) => (log.push(['verificarSessao', sessao]), conexao),
    enviarMensagemModeloComRetry: async (sessao, cliente, modelo, _a, _b, pix) => {
      enviados++;
      log.push(['whatsapp', { sessao, cliente: cliente.nome, telefone: cliente.telefone, modelo, pix: pix?.pixChave }]);
      return envios(enviados);
    },
  },
});
mock.module(url('../apps/api/src/modules/payments/pixConfig.ts'), {
  namedExports: { getPixConfig: async () => ({ pixChave: 'pix@loja' }) },
});
mock.module(url('../apps/api/src/modules/automation/cobrancasEnviosSchema.ts'), {
  namedExports: { ensureCobrancasEnviosSchema: async () => {} },
});
mock.module(url('../apps/api/src/modules/automation/schedulerLock.ts'), {
  namedExports: {
    withSchedulerLock: async (name, run) => (log.push(['trava', name]), { acquired: true, value: await run() }),
  },
});
mock.module('node:timers/promises', {
  namedExports: { setTimeout: async (ms) => { log.push(['pausa', ms]); } },
});
mock.method(Math, 'random', () => 0.5);

const scheduler = await import('../apps/api/src/modules/automation/cobrancasScheduler.ts');

// ---- Dados de exemplo ----

const regra = (extra: Record<string, unknown> = {}) => ({
  id: 11, titulo: 'Vence em 3 dias', userId: 7, tipo: 'vencimento', periodo: 3, tipoPeriodo: 'dias',
  horaEnvio: '09:00:00', diasSemana: '', jaRodouHoje: 0, minDelay: null, maxDelay: null,
  filtroServidor: null, filtroPlano: null, filtroArquivados: null, rodapeAntiban: 0,
  envioLotes: 0, loteTamanho: null, lotePausa: null, campanhaConfig: null,
  mensagem: 'Olá {nome}', mediaTipo: null, mediaPath: null, ...extra,
});
const acesso = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({
  id, nome, telefone: `+55 1199999${String(id).padStart(4, '0')}`, vencimento: '2026-03-13', valor: '30',
  servidor: 'Alpha', plano: 'Mensal', user: nome.toLowerCase(), acessoChave: 'principal', ...extra,
});
const clientes = [
  acesso(1, 'Ana'),
  acesso(1, 'Ana', { servidor: 'Beta', valor: '15', acessoChave: 'a1', user: 'ana2' }),
  acesso(2, 'Bruno'),
  acesso(3, 'Carla'),
];

// Respostas padrão: regra ativa, dispositivo conectado, reservas livres.
const base = ({ regras = [regra()], lista = clientes, extra = [] as Handler[] } = {}): Handler[] => [
  ...extra,
  [/^SELECT c\.id, c\.titulo/, () => regras],
  [/^SELECT \* FROM \(SELECT id, user_id/, () => lista],
  [/^SELECT sessao FROM whatsapp_devices/, () => [{ sessao: 'loja-7' }]],
  [/^SELECT status, automatica, campanha_config AS campanhaConfig FROM cobrancas/, (p) => [{ status: 'Ativo', automatica: 1, campanhaConfig: regras.find((r) => r.id === p.id)?.campanhaConfig ?? null }]],
  [/^SELECT status, campanha_config AS campanhaConfig FROM cobrancas WHERE id=:id AND user_id=:userId FOR UPDATE/, (p) => [{ status: 'Ativo', campanhaConfig: regras.find((r) => r.id === p.id)?.campanhaConfig ?? null }]],
  [/^SELECT id FROM clientes WHERE id = :id AND user_id = :userId FOR UPDATE/, (p) => [{ id: p.id }]],
];

// 12h de terça-feira, 10/03/2026, em São Paulo.
const MEIO_DIA = Date.parse('2026-03-10T15:00:00Z');

async function cenario(handlers: Handler[], run: () => Promise<unknown>, opcoes: { agora?: number; conexao?: Record<string, unknown>; envios?: (n: number) => Record<string, unknown> } = {}) {
  db = handlers;
  log = [];
  calls = new Map();
  enviados = 0;
  conexao = opcoes.conexao ?? { connected: true };
  envios = opcoes.envios ?? (() => ({ ok: true }));
  mock.timers.enable({ apis: ['Date'], now: opcoes.agora ?? MEIO_DIA });
  try {
    const resultado = await run().catch((error) => ({
      erro: error.message,
      causas: (error.errors ?? []).map((e) => e.message),
    }));
    return JSON.parse(JSON.stringify({ resultado, log }));
  } finally {
    mock.timers.reset();
  }
}

const monitor = () => {
  const observer = {
    start: () => log.push(['monitor', 'start']),
    stop: () => log.push(['monitor', 'stop']),
    checking: () => log.push(['monitor', 'checking']),
    checked: () => log.push(['monitor', 'checked']),
    idle: () => log.push(['monitor', 'idle']),
    failed: () => log.push(['monitor', 'failed']),
  };
  const tracker = {
    begin: async (rule, client, origin) => (log.push(['registro.inicio', rule.id, client.nome, origin]), `t-${client.id}`),
    finish: async (attempt, result) => { log.push(['registro.fim', attempt, result.ok]); },
  };
  return [observer, tracker] as const;
};
const automatico = () => scheduler.executarCobrancasAutomaticasUmaVez(...(monitor() as [any, any]));
const manual = (userId: unknown = 7, regraId: unknown = 11) => {
  const [, tracker] = monitor();
  return scheduler.dispararRegraManual(userId, regraId, tracker as any);
};

const campanha = (extra: Record<string, unknown> = {}) => JSON.stringify({ versao: 1, modo: 'unico', mensagem: 'Promoção {nome}', data: '2026-03-10', clientesIds: [1, 2], ...extra });
const falhaDepois = (n: number, resultado: Record<string, unknown>) => (i: number) => (i > n ? resultado : { ok: true });

const cenarios: Record<string, () => Promise<unknown>> = {
  'sem regras': () => cenario([[/^SELECT c\.id, c\.titulo/, () => []]], automatico),
  'antes do horário': () => cenario(base({ regras: [regra({ horaEnvio: '13:00:00' })] }), automatico),
  'fora do dia da semana': () => cenario(base({ regras: [regra({ diasSemana: '0,1,3' })] }), automatico),
  'dia da semana no formato antigo (1..7)': () => cenario(base({ regras: [regra({ diasSemana: '2' })] }), automatico),
  'já rodou hoje': () => cenario(base({ regras: [regra({ jaRodouHoje: 1 })] }), automatico),
  'envio normal com acessos agrupados': () => cenario(base(), automatico),
  'pausas personalizadas e em lotes': () => cenario(base({ regras: [regra({ minDelay: 1, maxDelay: 2, envioLotes: 1, loteTamanho: 2, lotePausa: 30 })] }), automatico),
  'sem dispositivo': () => cenario([[/^SELECT sessao FROM whatsapp_devices/, () => []], ...base()], automatico),
  'WhatsApp desconectado': () => cenario(base(), automatico, { conexao: { connected: false } }),
  'regra desativada no meio do lote': () => cenario(base({ extra: [[/^SELECT status, automatica/, (_p, n) => [{ status: n < 2 ? 'Ativo' : 'Pausada', automatica: 1, campanhaConfig: null }]]] }), automatico),
  'cliente já recebeu hoje': () => cenario(base({ extra: [[/^INSERT IGNORE INTO cobrancas_envios/, (p) => (p.clienteId === 2 ? { affectedRows: 0 } : { affectedRows: 1, insertId: 100 + p.clienteId })], [/^UPDATE cobrancas_envios SET status = 'pendente'/, () => ({ affectedRows: 0 })]] }), automatico),
  'recupera envio que não saiu': () => cenario(base({ lista: [acesso(2, 'Bruno')], extra: [[/^INSERT IGNORE INTO cobrancas_envios/, () => ({ affectedRows: 0 })], [/^UPDATE cobrancas_envios SET status = 'pendente'/, () => ({ affectedRows: 1 })], [/^SELECT id FROM cobrancas_envios/, () => [{ id: 555 }]]] }), automatico),
  'falhas: sem confirmação e não enviado': () => cenario(base(), automatico, { envios: (i) => (i === 1 ? { ok: false, error: 'timeout' } : i === 2 ? { ok: false, retrySafe: true, error: 'offline' } : { ok: true }) }),
  '5 falhas seguidas pausam a regra': () => cenario(base({ lista: [1, 2, 3, 4, 5, 6, 7].map((i) => acesso(i, `C${i}`)) }), automatico, { envios: () => ({ ok: false, retrySafe: true, error: 'banido' }) }),
  'erro numa regra não para as outras': () => cenario(base({ regras: [regra({ id: 11 }), regra({ id: 12, userId: 8 })], extra: [[/^SELECT \* FROM \(SELECT id, user_id/, (p) => (p.userId === 7 ? new Error('banco caiu') : clientes.slice(2))]] }), automatico),
  'várias contas em paralelo': () => cenario(base({ regras: [regra({ id: 11, horaEnvio: '08:00:00' }), regra({ id: 12, horaEnvio: '09:30:00' }), regra({ id: 13, userId: 8 })], lista: [acesso(2, 'Bruno')] }), automatico),
  'regra em minutos ignora horário e repetição do dia': () => cenario(base({ regras: [regra({ tipo: 'vencidos', tipoPeriodo: 'minutos', periodo: 30, horaEnvio: '23:00:00', jaRodouHoje: 1 })] }), automatico),
  'fim do teste reserva dentro de transação': () => cenario(base({ regras: [regra({ tipo: 'fim do teste', periodo: 60 })], lista: [acesso(4, 'Davi', { horaVencimento: '13:00:00' })], extra: [[/^SELECT \* FROM \(SELECT id, user_id.* AND id = :clientId/, () => [acesso(4, 'Davi', { horaVencimento: '13:00:00' })]]] }), automatico),
  'fim do teste já avisado ontem': () => cenario(base({ regras: [regra({ tipo: 'fim do teste', periodo: 600 })], lista: [acesso(4, 'Davi')], extra: [[/^SELECT \* FROM \(SELECT id, user_id.* AND id = :clientId/, () => [acesso(4, 'Davi')]], [/^SELECT id FROM cobrancas_envios WHERE cobranca_id = :ruleId/, () => [{ id: 1 }]]] }), automatico),
  'fim do teste que virou cliente': () => cenario(base({ regras: [regra({ tipo: 'fim do teste' })], lista: [acesso(4, 'Davi')], extra: [[/^SELECT \* FROM \(SELECT id, user_id.* AND id = :clientId/, () => []]] }), automatico),
  'campanha única no horário': () => cenario(base({ regras: [regra({ tipo: 'todos', campanhaConfig: campanha(), mediaTipo: 'image', mediaPath: 'x.png' })], lista: [acesso(1, 'Ana'), acesso(2, 'Bruno')] }), automatico),
  'campanha única antes do horário': () => cenario(base({ regras: [regra({ tipo: 'todos', horaEnvio: '15:00:00', campanhaConfig: campanha() })] }), automatico),
  'campanha expirada': () => cenario(base({ regras: [regra({ tipo: 'todos', campanhaConfig: campanha({ data: '2025-10-01' }) })] }), automatico),
  'campanha com configuração inválida': () => cenario(base({ regras: [regra({ tipo: 'todos', campanhaConfig: '{"versao":9}' })] }), automatico),
  'campanha alterada durante o envio': () => cenario(base({ regras: [regra({ tipo: 'todos', campanhaConfig: campanha() })], lista: [acesso(1, 'Ana')], extra: [[/^SELECT status, campanha_config AS campanhaConfig FROM cobrancas WHERE id=:id AND user_id=:userId FOR UPDATE/, () => [{ status: 'Ativo', campanhaConfig: campanha({ mensagem: 'Outra' }) }]]] }), automatico),
  'campanha semanal': () => cenario(base({ regras: [regra({ tipo: 'todos', diasSemana: '2', campanhaConfig: campanha({ modo: 'semanal', data: undefined }) })], lista: [acesso(1, 'Ana')] }), automatico),

  'manual: regra inválida': () => cenario([], () => manual('abc', 11)),
  'manual: regra não encontrada': () => cenario([], () => manual()),
  'manual: campanha não dispara à mão': () => cenario([[/^SELECT c\.id, c\.titulo/, () => [regra({ campanhaConfig: campanha() })]]], () => manual()),
  'manual: sem dispositivo': () => cenario([[/^SELECT sessao FROM whatsapp_devices/, () => []], ...base()], () => manual()),
  'manual: WhatsApp desconectado': () => cenario(base(), () => manual(), { conexao: { connected: false, error: 'Sessão expirada.' } }),
  'manual: envio completo': () => cenario(base({ regras: [regra({ horaEnvio: '23:00:00', jaRodouHoje: 1, envioLotes: 1, loteTamanho: 1, lotePausa: 5 })] }), () => manual()),
  'manual: com falhas': () => cenario(base(), () => manual(), { envios: falhaDepois(1, { ok: false, error: 'offline' }) }),
  'manual: falha sem risco de repetir': () => cenario(base(), () => manual(), { envios: falhaDepois(2, { ok: false, retrySafe: true, error: 'offline' }) }),
  'manual: 5 falhas seguidas': () => cenario(base({ lista: [1, 2, 3, 4, 5, 6].map((i) => acesso(i, `C${i}`)) }), () => manual(), { envios: () => ({ ok: false, retrySafe: true }) }),
  'manual: todos já receberam': () => cenario(base({ extra: [[/^INSERT IGNORE INTO cobrancas_envios/, () => ({ affectedRows: 0 })], [/^UPDATE cobrancas_envios SET status = 'pendente'/, () => ({ affectedRows: 0 })]] }), () => manual()),
};

const snapshotFile = new URL('./snapshots/cobrancas-scheduler.json', import.meta.url);

test('o agendador de cobranças mantém o comportamento gravado', async (t) => {
  const atual: Record<string, unknown> = {};
  for (const [nome, rodar] of Object.entries(cenarios)) atual[nome] = await rodar();
  if (process.env.UPDATE_SNAPSHOTS === '1' || !existsSync(snapshotFile)) {
    mkdirSync(new URL('./snapshots/', import.meta.url), { recursive: true });
    writeFileSync(snapshotFile, JSON.stringify(atual, null, 2) + '\n');
    t.diagnostic('Retrato atualizado em tests/snapshots/cobrancas-scheduler.json');
    return;
  }
  const gravado = JSON.parse(readFileSync(snapshotFile, 'utf8'));
  assert.deepEqual(Object.keys(atual), Object.keys(gravado), 'A lista de cenários mudou: rode UPDATE_SNAPSHOTS=1 npm test.');
  for (const nome of Object.keys(atual)) assert.deepEqual(atual[nome], gravado[nome], `Cenário mudou: ${nome}`);
});

// Regras importantes escritas por extenso, além do retrato.

const passos = (r: any, tipo: string) => r.log.filter((l) => l[0] === tipo);
const consultas = (r: any, padrao: RegExp) => r.log.filter((l) => padrao.test(String(l[1])));

test('acessos que vencem juntos viram uma mensagem só, com pausa entre clientes', async () => {
  const r: any = await cenarios['envio normal com acessos agrupados']();
  assert.deepEqual(passos(r, 'whatsapp').map((l) => l[1].cliente), ['Ana', 'Bruno', 'Carla']);
  assert.match(passos(r, 'whatsapp')[0][1].modelo.mensagem, /^Olá \{nome\}/);
  // Pausa padrão: entre 3 e 7 s; com Math.random = 0,5 dá 5 s. Nenhuma antes do primeiro.
  assert.deepEqual(passos(r, 'pausa').map((l) => l[1]), [5000, 5000]);
  assert.equal(consultas(r, /^UPDATE cobrancas SET ultima_execucao/).length, 1);
});

test('sem conexão nada é reservado nem marcado como executado', async () => {
  const r: any = await cenarios['WhatsApp desconectado']();
  assert.equal(consultas(r, /^(INSERT|UPDATE).*(cobrancas_envios|ultima_execucao)/).length, 0);
  assert.equal(passos(r, 'whatsapp').length, 0);
});

test('cinco falhas seguidas pausam a regra e param o lote', async () => {
  const r: any = await cenarios['5 falhas seguidas pausam a regra']();
  assert.equal(passos(r, 'whatsapp').length, 5);
  assert.equal(consultas(r, /^UPDATE cobrancas SET status = 'Pausada' WHERE id = :id$/).length, 1);
});

test('uma regra com erro aparece no monitor sem impedir as outras', async () => {
  const r: any = await cenarios['erro numa regra não para as outras']();
  assert.deepEqual(r.resultado.causas, ['banco caiu']);
  assert.deepEqual(passos(r, 'whatsapp').map((l) => l[1].cliente), ['Bruno', 'Carla']);
  assert.ok(r.log.some((l) => l[0] === 'monitor' && l[1] === 'failed'));
});

test('disparo manual resume o resultado para a tela', async () => {
  const r: any = await cenarios['manual: com falhas']();
  assert.deepEqual(
    { ok: r.resultado.ok, enviados: r.resultado.enviados, falhas: r.resultado.falhas, semConfirmacao: r.resultado.semConfirmacao },
    { ok: false, enviados: 1, falhas: 2, semConfirmacao: 2 },
  );
});
