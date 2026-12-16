// Resposta automática do WhatsApp: banco e envio trocados por falsos.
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
const { createAutoReply, detectarIntencao, mesmoTelefone, textoVencimento } = await import(
  '../apps/api/src/modules/whatsapp/autoReply.ts'
);

test('reconhece pedidos curtos e ignora conversa e comprovante', () => {
  assert.equal(detectarIntencao('Pix'), 'pix');
  assert.equal(detectarIntencao('quero renovar!'), 'pix');
  assert.equal(detectarIntencao('manda a chave'), 'pix');
  assert.equal(detectarIntencao('Quando vence?'), 'vencimento');
  assert.equal(detectarIntencao('meu plano venceu, manda o pix'), 'vencimento');
  assert.equal(detectarIntencao('já paguei o pix'), null);
  assert.equal(detectarIntencao('segue o comprovante'), null);
  assert.equal(detectarIntencao('oi tudo bem'), null);
  assert.equal(detectarIntencao('o canal de esportes travou ontem a noite quando fui pagar a conta'), null);
});

test('telefone casa com e sem o nono dígito', () => {
  assert.ok(mesmoTelefone('(61) 99999-8888', '5561999998888'));
  assert.ok(mesmoTelefone('61 99999-8888', '556199998888'));
  assert.ok(!mesmoTelefone('62 99999-8888', '556199998888'));
  assert.ok(!mesmoTelefone('', '556199998888'));
});

test('texto do vencimento lista cada acesso', () => {
  assert.match(textoVencimento([{ plano: 'Mensal', vencimento: '2026-12-10' }], '2026-12-16', true), /Seu plano \*Mensal\* venceu em \*10\/12\/2026\*\.[\s\S]*mandar \*pix\*/);
  const dois = textoVencimento([
    { user: 'ana1', plano: 'Mensal', vencimento: '2026-12-16' },
    { user: 'ana2', plano: 'Mensal', vencimento: '2027-01-02' },
  ], '2026-12-16', false);
  assert.match(dois, /ana1: \*vence hoje\*\n• ana2: vence em \*02\/01\/2027\*$/);
});

function fake({ ativa = 1, recente = null as any, pix = { pixChave: 'k', pixNome: 'N', pixTipo: 'cpf' } as any, gateway = null as any, clientes = [{ id: 3, nome: 'Ana', telefone: '(61) 99999-8888', telefone_secundario: null, plano: 'Mensal', valor: '30.00', vencimento: '2026-12-20' }] } = {}) {
  const writes: [string, any][] = [];
  const envios: any[] = [];
  let dup = false;
  const receber = createAutoReply({
    ensureSchema: async () => {},
    today: () => '2026-12-16',
    queryOne: async (sql: string) =>
      sql.includes('FROM whatsapp_devices') ? { userId: 7, ativa } : sql.includes('whatsapp_auto_replies') ? recente : null,
    queryRows: async () => clientes,
    execute: async (sql: string, params: any) => {
      if (sql.includes('INSERT INTO whatsapp_auto_replies')) {
        if (dup) throw Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
        dup = true;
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
const corpo = (text: string, id = 'M1') => ({ session: 's1', events: [{ id, phone: '556199998888', text }] });

test('cliente que pede o Pix recebe a cobrança no número que mandou', async () => {
  const { receber, writes, envios } = fake();
  const { processed, tarefas } = await receber(corpo('pix'));
  await tarefas;
  assert.equal(processed, 1);
  assert.equal(envios.length, 1);
  const [sessao, cliente, modelo] = envios[0];
  assert.equal(sessao, 's1');
  assert.equal(cliente.telefone, '556199998888');
  assert.match(modelo.mensagem, /\{cobranca_pix\}/);
  assert.ok(writes.some(([sql, p]) => sql.startsWith('UPDATE whatsapp_auto_replies') && p.resultado === 'enviada'));
  assert.ok(writes.some(([sql]) => sql.includes("'Resposta automática'")));
});

test('sem chave Pix usa o link do banco; sem nenhum avisa o responsável', async () => {
  const link = fake({ pix: {}, gateway: { provider: 'x' } });
  await (await link.receber(corpo('renovar'))).tarefas;
  assert.match(link.envios[0][2].mensagem, /\{link_cliente\}/);
  const nada = fake({ pix: {}, gateway: null });
  await (await nada.receber(corpo('pix'))).tarefas;
  assert.equal(nada.envios.length, 0);
  assert.ok(nada.writes.some(([sql]) => sql.includes('INSERT INTO notificacoes')));
});

test('não responde desligada, repetida, sem pedido ou de número desconhecido', async () => {
  for (const [opcoes, texto] of [
    [{ ativa: 0 }, 'pix'],
    [{ recente: { id: 1 } }, 'pix'],
    [{}, 'bom dia'],
    [{ clientes: [{ id: 3, nome: 'Ana', telefone: '(62) 99999-8888' }] }, 'pix'],
  ] as [any, string][]) {
    const { receber, envios } = fake(opcoes);
    const { processed, tarefas } = await receber(corpo(texto));
    await tarefas;
    assert.equal(processed, 1);
    assert.equal(envios.length, 0, JSON.stringify(opcoes) + texto);
  }
  // A mesma mensagem repassada duas vezes é respondida uma vez.
  const { receber, envios } = fake();
  await (await receber(corpo('pix', 'X'))).tarefas;
  await (await receber(corpo('pix', 'X'))).tarefas;
  assert.equal(envios.length, 1);
});
