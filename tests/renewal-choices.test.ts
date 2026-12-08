import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escolhasRenovacao } from '../shared/clients/renewal.ts';
import {
  contextoAvisoCobranca,
  mensagemCobrancaPorAcesso,
} from '../apps/api/src/modules/automation/cobrancaDestinatarios.ts';

const mensal = async () => ({ periodo: 1, tipo: 'Meses', creditoGastos: 1 });

function cliente(adicional: Record<string, unknown>) {
  return {
    plano: 'Mensal',
    servidor: 'UNITV',
    valor: 30,
    telas: 1,
    vencimento: '2026-12-10',
    user: '',
    plano_adicional: JSON.stringify({
      id: 'conta-2',
      plano: 'Mensal',
      valor: 25,
      telas: 1,
      vencimento: '2026-12-20',
      user: '',
      ...adicional,
    }),
  };
}

test('servidores diferentes: mantém os nomes dos servidores', async () => {
  const grupos = await escolhasRenovacao(cliente({ servidor: 'GENIAL' }), mensal);
  assert.deepEqual(
    grupos.map((g) => g.label),
    ['Renovar os dois servidores', 'UNITV — Mensal', 'GENIAL — Mensal'],
  );
  assert.equal(grupos[0].opcoes[0].label, 'UNITV: 1 mês + GENIAL: 1 mês');
});

test('duas contas no mesmo servidor: diz qual conta é qual', async () => {
  const grupos = await escolhasRenovacao(cliente({ servidor: 'UNITV' }), mensal);
  assert.deepEqual(
    grupos.map((g) => g.label),
    [
      'Renovar as duas contas',
      'UNITV · conta 1 — Mensal',
      'UNITV · conta 2 — Mensal',
    ],
  );
  assert.equal(
    grupos[0].opcoes[0].label,
    'UNITV · conta 1: 1 mês + UNITV · conta 2: 1 mês',
  );
  assert.equal(grupos[0].opcoes[0].valor, 55);
});

test('mesmo servidor com usuário: o nome da conta não mostra o usuário', async () => {
  const grupos = await escolhasRenovacao(
    cliente({ servidor: 'UNITV', user: 'maria2' }),
    mensal,
  );
  assert.equal(grupos[2].label, 'UNITV · conta 2 — Mensal');
});

test('a senha da segunda conta não vai para as opções nem para o pagamento', async () => {
  const grupos = await escolhasRenovacao(
    cliente({ servidor: 'UNITV', senha: 'senha-protegida' }),
    mensal,
  );
  const itens = grupos.flatMap((g) => ('itens' in g.dados ? g.dados.itens : []));
  assert.ok(itens.length > 0);
  assert.ok(itens.every((item) => !('senha' in item)));
});

test('mensagem com duas contas do mesmo servidor: resumo sem usuário nem senha', () => {
  const acessos = [
    { servidor: 'UNITV', valor: 25, acessoChave: 'principal', user: 'js7hcs', senha: 'x' },
    { servidor: 'UNITV', valor: 25, acessoChave: 'conta-2', user: 'outro', senha: 'y' },
  ];
  const texto = mensagemCobrancaPorAcesso('{resumo_acessos}', { acessosCobranca: acessos });
  // Troco quebras de linha por espaço para comparar linha a linha.
  assert.deepEqual(texto.replace(/\s/g, ' ').split(/ (?=UNITV|Total)/), [
    'As duas contas abaixo vencem em {vencimento}:',
    'UNITV · conta 1 — R$25,00',
    'UNITV · conta 2 — R$25,00',
    'Total: R$50,00',
  ]);
  assert.doesNotMatch(texto, /js7hcs|outro/);
  assert.equal(contextoAvisoCobranca(acessos).servidor, 'UNITV (2 contas)');
});

test('mensagem com servidores diferentes continua igual', () => {
  const acessos = [
    { servidor: 'UNITV', valor: 25, acessoChave: 'principal' },
    { servidor: 'GENIAL', valor: 30, acessoChave: 'conta-2' },
  ];
  const texto = mensagemCobrancaPorAcesso('{resumo_acessos}', { acessosCobranca: acessos });
  assert.match(texto, /^Os dois servidores abaixo vencem/);
  assert.match(texto, /\nUNITV — /);
  assert.equal(contextoAvisoCobranca(acessos).servidor, 'UNITV + GENIAL');
});
