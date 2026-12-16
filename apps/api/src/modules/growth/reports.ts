// Página Relatórios: previsão de caixa, resumo mensal (com planilha),
// lucro por servidor, recuperação de vencidos, conversão de testes e
// indicações. Cada consulta filtra pela conta logada.
import { execute, queryOne, queryRows } from '../../core/db/mysql.ts';
import { requireAuth } from '../../core/middleware/auth.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { escolherProvedor } from '../payments/paymentProvider.ts';
import { ensureGrowthSchema } from './growthSchema.ts';
import { listarCupons } from './cupons.ts';
import {
  ETAPAS_RECUPERACAO,
  RecuperacaoError,
  createRecoverySequence,
  tituloEtapa,
} from './recovery.ts';
import { MAX_DIAS_INDICACAO, createReferralRewards } from './referrals.ts';
import {
  conversaoDeTestes,
  mesValido,
  previsaoDeCaixa,
  primeiroDiaDoMes,
  resumoMensal,
  rotuloMes,
  transacoesCsv,
  ultimoDiaDoMes,
  ultimosMeses,
  vencidosPorFaixa,
} from './reportData.ts';

// Contas principal e adicional como linhas separadas (mesma ideia da cobrança).
const json = (campo: string) =>
  `JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.${campo}'))`;
const CONTAS_SQL = `SELECT id, nome, servidor, vencimento, valor FROM (
    SELECT id, nome, servidor, vencimento, valor, status, arquivado
      FROM clientes WHERE user_id = :userId
    UNION ALL
    SELECT id, nome, ${json('servidor')}, CAST(${json('vencimento')} AS DATE),
           CAST(${json('valor')} AS DECIMAL(12,2)), status, arquivado
      FROM clientes WHERE user_id = :userId AND plano_adicional IS NOT NULL
  ) contas
 WHERE status = 'Ativo' AND arquivado = 0
   AND vencimento BETWEEN DATE_SUB(:today, INTERVAL 30 DAY) AND DATE_ADD(:today, INTERVAL 30 DAY)`;

const num = (value: unknown) => Number(value || 0);

export async function dadosRelatorios(userId: number, query: Record<string, unknown> = {}) {
  await ensureGrowthSchema();
  const today = appTodayIso();
  const meses = ultimosMeses(today, 12);
  const inicio12 = primeiroDiaDoMes(meses[0]);
  const mesServidor = mesValido(query.mes, today);
  const params = { userId, today, inicio12 };
  const [
    contas,
    vendas,
    novos,
    perdidos,
    servidores,
    vencidos,
    recuperados,
    regrasVencidos,
    testes,
    testesAtivos,
    regraFimTeste,
    usuario,
    ranking,
    recompensas,
    clientesIndicados,
  ] = await Promise.all([
    queryRows(CONTAS_SQL, params),
    queryRows(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS mes, COUNT(*) AS vendas, SUM(valor_venda) AS receita,
              SUM(custo) AS custo, SUM(lucro) AS lucro
         FROM transacoes WHERE user_id = :userId AND data >= :inicio12 GROUP BY mes`,
      params,
    ),
    queryRows(
      `SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '-03:00'), '%Y-%m') AS mes, COUNT(*) AS total
         FROM clientes WHERE user_id = :userId AND status <> 'Teste'
          AND created_at >= DATE_SUB(:inicio12, INTERVAL 1 DAY) GROUP BY mes`,
      params,
    ),
    // Perdido: venceu no mês e segue sem renovar há mais de 7 dias.
    queryRows(
      `SELECT DATE_FORMAT(vencimento, '%Y-%m') AS mes, COUNT(*) AS total
         FROM clientes WHERE user_id = :userId AND status <> 'Teste'
          AND vencimento >= :inicio12 AND vencimento < DATE_SUB(:today, INTERVAL 7 DAY)
        GROUP BY mes`,
      params,
    ),
    queryRows(
      `SELECT COALESCE(NULLIF(TRIM(servidor), ''), 'Sem servidor') AS servidor, COUNT(*) AS vendas,
              SUM(valor_venda) AS receita, SUM(custo) AS custo, SUM(lucro) AS lucro
         FROM transacoes WHERE user_id = :userId AND data BETWEEN :inicio AND :fim
        GROUP BY servidor ORDER BY lucro DESC, receita DESC`,
      { userId, inicio: primeiroDiaDoMes(mesServidor), fim: ultimoDiaDoMes(mesServidor) },
    ),
    queryRows(
      `SELECT vencimento, valor FROM clientes
        WHERE user_id = :userId AND status = 'Ativo' AND arquivado = 0
          AND vencimento < :today AND vencimento >= DATE_SUB(:today, INTERVAL 60 DAY)`,
      params,
    ),
    // Quem recebeu mensagem de "Vencidos" e pagou em até 30 dias.
    queryOne(
      `SELECT COUNT(*) AS contatados, COALESCE(SUM(pago.total > 0), 0) AS recuperados,
              COALESCE(SUM(pago.total), 0) AS receita
         FROM (SELECT contato.cliente_id,
                      (SELECT SUM(t.valor_venda) FROM transacoes t
                        WHERE t.user_id = :userId AND t.cliente_id = contato.cliente_id
                          AND t.valor_venda > 0
                          AND t.data BETWEEN contato.envio AND DATE_ADD(contato.envio, INTERVAL 30 DAY)) AS total
                 FROM (SELECT e.cliente_id, MIN(e.data_envio) AS envio
                         FROM cobrancas_envios e
                         JOIN cobrancas r ON r.id = e.cobranca_id AND r.user_id = :userId AND r.tipo = 'Vencidos'
                        WHERE e.status = 'enviado' AND e.data_envio >= DATE_SUB(:today, INTERVAL 90 DAY)
                        GROUP BY e.cliente_id) contato) pago`,
      params,
    ),
    queryRows(
      `SELECT id, titulo, periodo, status FROM cobrancas
        WHERE user_id = :userId AND tipo = 'Vencidos' ORDER BY periodo ASC, id ASC`,
      params,
    ),
    // Teste criado pelo painel (histórico) ou ainda em andamento.
    queryRows(
      `SELECT g.cliente_id, DATE_FORMAT(g.criado, '%Y-%m-%d') AS criadoEm,
              EXISTS (SELECT 1 FROM transacoes t
                       WHERE t.user_id = :userId AND t.cliente_id = g.cliente_id
                         AND t.valor_venda > 0 AND t.data >= DATE(g.criado)) AS convertido
         FROM (SELECT teste.cliente_id, MIN(teste.criado) AS criado
                 FROM (SELECT cliente_id, CONVERT_TZ(created_at, '+00:00', '-03:00') AS criado
                         FROM client_activity WHERE user_id = :userId AND titulo = 'Teste criado'
                       UNION ALL
                       SELECT id, CONVERT_TZ(created_at, '+00:00', '-03:00') FROM clientes
                        WHERE user_id = :userId AND status = 'Teste') teste
                GROUP BY teste.cliente_id) g
        WHERE g.criado >= DATE_SUB(:today, INTERVAL 6 MONTH)`,
      params,
    ),
    queryOne(
      "SELECT COUNT(*) AS total FROM clientes WHERE user_id = :userId AND status = 'Teste' AND arquivado = 0",
      params,
    ),
    queryOne(
      "SELECT id FROM cobrancas WHERE user_id = :userId AND tipo = 'Fim do teste' AND status = 'Ativo' LIMIT 1",
      params,
    ),
    queryOne('SELECT indicacao_dias AS dias FROM users WHERE id = :userId LIMIT 1', params),
    queryRows(
      `SELECT i.id, i.nome, COUNT(*) AS indicados, SUM(x.pagou) AS pagantes,
              COALESCE(SUM(x.dias), 0) AS dias
         FROM (SELECT c.indicado_por AS indicadorId, r.dias,
                      EXISTS (SELECT 1 FROM transacoes t WHERE t.user_id = c.user_id
                               AND t.cliente_id = c.id AND t.valor_venda > 0) AS pagou
                 FROM clientes c
                 LEFT JOIN indicacao_recompensas r ON r.user_id = c.user_id AND r.indicado_id = c.id
                WHERE c.user_id = :userId AND c.indicado_por IS NOT NULL) x
         JOIN clientes i ON i.id = x.indicadorId AND i.user_id = :userId
        GROUP BY i.id, i.nome ORDER BY indicados DESC, pagantes DESC, i.nome ASC LIMIT 20`,
      params,
    ),
    queryRows(
      `SELECT r.dias, r.vencimento_novo AS vencimentoNovo, r.created_at AS criadoEm,
              i.nome AS indicador, c.nome AS indicado
         FROM indicacao_recompensas r
         LEFT JOIN clientes i ON i.id = r.indicador_id AND i.user_id = r.user_id
         LEFT JOIN clientes c ON c.id = r.indicado_id AND c.user_id = r.user_id
        WHERE r.user_id = :userId AND r.dias > 0
        ORDER BY r.id DESC LIMIT 10`,
      params,
    ),
    queryOne(
      'SELECT COUNT(*) AS total FROM clientes WHERE user_id = :userId AND indicado_por IS NOT NULL',
      params,
    ),
  ]);
  const vencidosAgora = vencidos.reduce(
    (total, row) => ({ clientes: total.clientes + 1, valor: total.valor + Math.round(num(row.valor) * 100) }),
    { clientes: 0, valor: 0 },
  );
  const existentes = new Set(regrasVencidos.map((regra) => String(regra.titulo).trim().toLowerCase()));
  const cupons = (await listarCupons(userId)).filter((cupom) => cupom.situacao === 'Ativo');
  const [pix, provedor] = await Promise.all([getPixConfig(userId), escolherProvedor(userId)]);
  return {
    hoje: today,
    previsao: previsaoDeCaixa(today, contas),
    mensal: resumoMensal(today, vendas, novos, perdidos),
    servidores: {
      mes: mesServidor,
      rotulo: rotuloMes(mesServidor),
      meses: [...meses].reverse().map((mes) => ({ mes, rotulo: rotuloMes(mes) })),
      linhas: servidores.map((row) => ({
        servidor: String(row.servidor),
        vendas: num(row.vendas),
        receita: num(row.receita),
        custo: num(row.custo),
        lucro: num(row.lucro),
      })),
    },
    recuperacao: {
      vencidos: { clientes: vencidosAgora.clientes, valor: vencidosAgora.valor / 100 },
      faixas: vencidosPorFaixa(today, vencidos),
      contatados: num(recuperados?.contatados),
      recuperados: num(recuperados?.recuperados),
      receita: num(recuperados?.receita),
      regras: regrasVencidos.map((regra) => ({
        id: Number(regra.id),
        titulo: String(regra.titulo),
        periodo: num(regra.periodo),
        ativa: regra.status === 'Ativo',
      })),
      sequenciaCompleta: ETAPAS_RECUPERACAO.every((dias) => existentes.has(tituloEtapa(dias).toLowerCase())),
      pagamento: pix?.pixChave && pix?.pixNome && pix?.pixTipo ? 'pix' : provedor ? 'link' : 'texto',
      linkDisponivel: Boolean(provedor),
      cupons: cupons.map(({ id, codigo, descricao }) => ({ id, codigo, descricao })),
    },
    testes: {
      ...conversaoDeTestes(today, testes),
      emAndamento: num(testesAtivos?.total),
      lembreteAtivo: Boolean(regraFimTeste),
    },
    indicacoes: {
      dias: num(usuario?.dias),
      maxDias: MAX_DIAS_INDICACAO,
      indicados: num(clientesIndicados?.total),
      ranking: ranking.map((row) => ({
        id: Number(row.id),
        nome: String(row.nome),
        indicados: num(row.indicados),
        pagantes: num(row.pagantes),
        dias: num(row.dias),
      })),
      recompensas: recompensas.map((row) => ({
        indicador: String(row.indicador || 'Cliente removido'),
        indicado: String(row.indicado || 'Cliente removido'),
        dias: num(row.dias),
        vencimentoNovo: row.vencimentoNovo ? String(row.vencimentoNovo).slice(0, 10) : '',
        criadoEm: row.criadoEm ? String(row.criadoEm).slice(0, 10) : '',
      })),
    },
  };
}

const criarRecuperacao = createRecoverySequence({
  pixConfigurado: async (userId) => {
    const pix = await getPixConfig(userId);
    return Boolean(pix?.pixChave && pix?.pixNome && pix?.pixTipo);
  },
  linkConfigurado: async (userId) => Boolean(await escolherProvedor(userId)),
});
const processarIndicacoes = createReferralRewards();

export function installReportRoutes(app) {
  const back = (res, ancora = '') => res.redirect(303, `/relatorios${ancora}`);
  app.get('/relatorios', requireAuth, async (req, res, next) => {
    try {
      sendPage(res, 'pages/relatorios', {
        title: 'Relatórios',
        subtitle: 'Caixa, vendas, recuperação, testes e indicações',
        relatorio: await dadosRelatorios(Number(req.session.user.id), req.query || {}),
      });
    } catch (error) {
      next(error);
    }
  });
  // Planilha das vendas de um mês (abre no Excel e no Google Planilhas).
  app.get('/relatorios/transacoes.csv', requireAuth, async (req, res, next) => {
    try {
      const mes = mesValido(req.query?.mes, appTodayIso());
      const rows = await queryRows(
        `SELECT data, cliente_nome AS clienteNome, descricao, plano, servidor, telas, creditos,
                forma_pagamento AS formaPagamento, valor_venda AS valorVenda, custo, lucro
           FROM transacoes WHERE user_id = :userId AND data BETWEEN :inicio AND :fim
          ORDER BY data ASC, id ASC`,
        { userId: Number(req.session.user.id), inicio: primeiroDiaDoMes(mes), fim: ultimoDiaDoMes(mes) },
      );
      res
        .set('Cache-Control', 'private, no-store')
        .set('Content-Type', 'text/csv; charset=utf-8')
        .set('Content-Disposition', `attachment; filename="vendas-${mes}.csv"`)
        .send(transacoesCsv(rows));
    } catch (error) {
      next(error);
    }
  });
  app.post('/relatorios', requireAuth, async (req, res, next) => {
    const userId = Number(req.session.user.id);
    const action = String(req.body?.action || '');
    try {
      await ensureGrowthSchema();
      if (action === 'indicacao') {
        const texto = String(req.body?.dias ?? '').trim();
        const dias = texto === '' ? 0 : Number(texto);
        if (!Number.isSafeInteger(dias) || dias < 0 || dias > MAX_DIAS_INDICACAO) {
          req.flash('error', `Informe de 0 a ${MAX_DIAS_INDICACAO} dias de bônus.`);
          return back(res, '#indicacoes');
        }
        await execute('UPDATE users SET indicacao_dias = :dias WHERE id = :userId', { dias, userId });
        let concedidos = 0;
        if (dias) concedidos = await processarIndicacoes(userId).catch(() => 0);
        req.flash(
          'success',
          !dias
            ? 'Bônus de indicação desligado.'
            : `Quem indicar ganha ${dias} dias quando o indicado pagar.` +
                (concedidos ? ` ${concedidos} bônus já foram dados agora; veja as notificações.` : ''),
        );
        return back(res, '#indicacoes');
      }
      if (action === 'recuperacao') {
        const cupomId = Number(req.body?.cupom_id) || null;
        const { criadas } = await criarRecuperacao(userId, cupomId);
        req.flash(
          'success',
          criadas
            ? `Sequência criada: ${criadas} mensagem(ns) aos 7, 15 e 30 dias depois do vencimento. As regras estão pausadas: revise o texto em Mensagens e ative em Automação.`
            : 'A sequência de recuperação já existe em Automação.',
        );
        return back(res, '#recuperacao');
      }
      req.flash('error', 'Ação inválida.');
      back(res);
    } catch (error) {
      if (error instanceof RecuperacaoError) {
        req.flash('error', error.message);
        return back(res, '#recuperacao');
      }
      next(error);
    }
  });
}
