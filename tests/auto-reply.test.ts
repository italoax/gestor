// Respostas automáticas do WhatsApp: regras, banco e envio trocados por falsos.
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
  REGRAS_INICIAIS,
  RegraRespostaError,
  createAutoReply,
  escolherRegra,
  lerFormularioRegra,
  listaVencimentos,
  mesmoTelefone,
  regraDaLinha,
  textoDaRegra,
} = await import('../apps/api/src/modules/whatsapp/autoReply.ts');

const iniciais = REGRAS_INICIAIS.map((regra, index) =>
  regraDaLinha({ ...regra, id: index + 1, ativo: 1 }),
);
const teste = regraDaLinha({ id: 9, nome: 'Teste', acao: 'mensagem', modo: 'exata', palavras: 'teste, quero testar', ignorar: '', texto: 'Oi {primeiro_nome}!', intervaloMin: 0, soClientes: 0, ativo: 1 });
const regras = [...iniciais, teste];
const nomeDa = (texto: string) => escolherRegra(regras, texto)?.nome ?? null;

test('regras iniciais reconhecem pedidos curtos e ignoram comprovante', () => {
  assert.equal(nomeDa('Pix'), 'Pedido de Pix');
  assert.equal(nomeDa('quero renovar!'), 'Pedido de Pix');
  assert.equal(nomeDa('Quando vence?'), 'Vencimento');
  assert.equal(nomeDa('meu plano venceu, manda o pix'), 'Vencimento');
  assert.equal(nomeDa('já paguei o pix'), null);
  assert.equal(nomeDa('segue o comprovante'), null);
  assert.equal(nomeDa('oi tudo bem'), null);
  assert.equal(nomeDa('o canal de esportes travou ontem a noite quando fui pagar a conta'), null);
});

test('modo exato só responde a mensagem igual; regra pausada não responde', () => {
  assert.equal(nomeDa('Quero testar'), 'Teste');
  assert.equal(nomeDa('teste'), 'Teste');
  assert.equal(nomeDa('o teste acabou'), null);
  assert.equal(escolherRegra([{ ...teste, ativo: false }], 'teste'), null);
});

test('formulário valida e normaliza a regra', () => {
  const regra = lerFormularioRegra({ nome: ' Suporte ', acao: 'mensagem', modo: 'contem', palavras: 'Suporte; AJUDA, ajuda', texto: 'Já te chamo', intervalo_min: '30', so_clientes: '0' });
  assert.deepEqual(regra, { nome: 'Suporte', acao: 'mensagem', modo: 'contem', palavras: 'suporte, ajuda', ignorar: '', texto: 'Já te chamo', intervaloMin: 30, soClientes: 0 });
  // Cobrança sempre só para clientes.
  assert.equal(lerFormularioRegra({ nome: 'P', acao: 'pix', palavras: 'pix', texto: 'Segue', so_clientes: '0' }).soClientes, 1);
  for (const body of [
    { acao: 'mensagem', palavras: 'x', texto: 'y' },
    { nome: 'A', acao: 'outra', palavras: 'x' },
    { nome: 'A', acao: 'mensagem', palavras: ' , ', texto: 'y' },
    { nome: 'A', acao: 'mensagem', palavras: 'x' },
    { nome: 'A', acao: 'pix', palavras: 'x', texto: 'y', intervalo_min: '2000' },
    { nome: 'A', acao: 'pix', palavras: 'x' },
  ])
    assert.throws(() => lerFormularioRegra(body), RegraRespostaError);
});

test('texto da cobrança sempre termina com o Pix ou o link', () => {
  const pix = textoDaRegra({ acao: 'pix', texto: 'Segue {link_cliente} o pix' }, { forma: 'pix' });
  assert.equal(pix, 'Segue  o pix\n\n{cobranca_pix}');
  assert.match(textoDaRegra({ acao: 'pix', texto: 'Renove:' }, { forma: 'link' }), /\n🔗 \{link_cliente\}$/);
});

test('vencimento lista cada acesso no lugar da variável', () => {
  assert.equal(listaVencimentos([{ plano: 'Mensal', vencimento: '2026-12-10' }], '2026-12-16'), 'Seu plano *Mensal* venceu em *10/12/2026*.');
  const texto = textoDaRegra(
    { acao: 'vencimento', texto: 'Oi! {lista_vencimentos} Até mais.' },
    { clientes: [{ user: 'ana1', vencimento: '2026-12-16' }, { user: 'ana2', vencimento: '2027-01-02' }], hoje: '2026-12-16' },
  );
  assert.equal(texto, 'Oi! Seus acessos:\n• ana1: *vence hoje*\n• ana2: vence em *02/01/2027* Até mais.');
});

test('telefone casa com e sem o nono dígito', () => {
  assert.ok(mesmoTelefone('(61) 99999-8888', '5561999998888'));
  assert.ok(mesmoTelefone('61 99999-8888', '556199998888'));
  assert.ok(!mesmoTelefone('62 99999-8888', '556199998888'));
});

const ana = { id: 3, nome: 'Ana', telefone: '(61) 99999-8888', telefone_secundario: null, plano: 'Mensal', valor: '30.00', vencimento: '2026-12-20' };
function fake({ ativa = 1, recente = null as any, pix = { pixChave: 'k', pixNome: 'N', pixTipo: 'cpf' } as any, gateway = null as any, clientes = [ana] as any[], lista = regras } = {}) {
  const writes: [string, any][] = [];
  const envios: any[] = [];
  const vistos = new Set();
  const receber = createAutoReply({
    ensureSchema: async () => {},
    today: () => '2026-12-16',
    queryOne: async (sql: string) =>
      sql.includes('FROM whatsapp_devices') ? { userId: 7, ativa } : sql.includes('whatsapp_auto_replies') ? recente : null,
    queryRows: async (sql: string) =>
      sql.includes('whatsapp_auto_reply_rules')
        ? lista.map((r) => ({ ...r, ativo: r.ativo ? 1 : 0, soClientes: r.soClientes ? 1 : 0 }))
        : clientes,
    execute: async (sql: string, params: any) => {
      if (sql.includes('INSERT INTO whatsapp_auto_replies')) {
        if (vistos.has(params.messageId)) throw Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
        vistos.add(params.messageId);
      }
      writes.push([sql.replace(/\s+/g, ' ').trim(), params]);
      return { insertId: 90 };
    },
    pixConfig: async () => pix,
    provedor: async () => gateway,
    enviar: async (...args: any[]) => {
      envios.push(args);
      return { ok: true };
    },
    onError: (error: unknown) => {
      throw error;
    },
  });
  return { receber, writes, envios };
}
const corpo = (text: string, id = 'M1') => ({ session: 's1', events: [{ id, phone: '556199998888', text, pushName: 'Bruno Lima' }] });

test('cliente que pede o Pix recebe a cobrança no número que mandou', async () => {
  const { receber, writes, envios } = fake();
  const { processed, tarefas } = await receber(corpo('pix'));
  await tarefas;
  assert.equal(processed, 1);
  const [sessao, cliente, modelo] = envios[0];
  assert.equal(sessao, 's1');
  assert.equal(cliente.telefone, '556199998888');
  assert.match(modelo.mensagem, /\{cobranca_pix\}$/);
  const registro = writes.find(([sql]) => sql.startsWith('INSERT INTO whatsapp_auto_replies'))!;
  assert.equal(registro[1].regraId, 2);
  assert.ok(writes.some(([sql, p]) => sql.startsWith('UPDATE whatsapp_auto_replies') && p.resultado === 'enviada'));
  assert.ok(writes.some(([sql]) => sql.includes("'Resposta automática'")));
});

test('sem chave Pix usa o link; sem nenhum avisa o responsável', async () => {
  const link = fake({ pix: {}, gateway: { provider: 'x' } });
  await (await link.receber(corpo('renovar'))).tarefas;
  assert.match(link.envios[0][2].mensagem, /\{link_cliente\}$/);
  const nada = fake({ pix: {}, gateway: null });
  await (await nada.receber(corpo('pix'))).tarefas;
  assert.equal(nada.envios.length, 0);
  assert.ok(nada.writes.some(([sql]) => sql.includes('INSERT INTO notificacoes')));
});

test('mensagem personalizada responde quem não é cliente com o nome do WhatsApp', async () => {
  const { receber, envios, writes } = fake({ clientes: [] });
  await (await receber(corpo('teste'))).tarefas;
  assert.equal(envios.length, 1);
  assert.equal(envios[0][1].nome, 'Bruno Lima');
  assert.equal(envios[0][2].mensagem, 'Oi {primeiro_nome}!');
  assert.ok(!writes.some(([sql]) => sql.includes('client_activity')));
  // Cobrança para número desconhecido não sai.
  const pix = fake({ clientes: [] });
  await (await pix.receber(corpo('pix'))).tarefas;
  assert.equal(pix.envios.length, 0);
});

test('não responde desligada, repetida, sem regra ou de outro número', async () => {
  for (const [opcoes, texto] of [
    [{ ativa: 0 }, 'pix'],
    [{ recente: { id: 1 } }, 'pix'],
    [{}, 'bom dia'],
    [{ clientes: [{ ...ana, telefone: '(62) 99999-8888' }] }, 'pix'],
    [{ lista: [] }, 'pix'],
  ] as [any, string][]) {
    const { receber, envios } = fake(opcoes);
    const { processed, tarefas } = await receber(corpo(texto));
    await tarefas;
    assert.equal(processed, 1);
    assert.equal(envios.length, 0, JSON.stringify(opcoes) + texto);
  }
  const { receber, envios } = fake();
  await (await receber(corpo('pix', 'X'))).tarefas;
  await (await receber(corpo('pix', 'X'))).tarefas;
  assert.equal(envios.length, 1);
});
