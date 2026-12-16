import { dashboardState } from './dashboardCache.ts';
import { loadDashboardAttention } from './dashboardAttention.ts';
import { contasSql, rotuloConta } from './dashboardContas.ts';

import {
  workflowResult,
  raiseWorkflowError,
} from '../../core/web/workflowReply.ts';
export function createDashboardWorkflow({
  queryRows,
  appTodayIso,
  resumirAcessos,
  PAIS_NOME,
  UF_NOME,
  paisFromTelefone,
  ufFromTelefone,
}) {
  async function count(sql, params) {
    const rows = await queryRows(sql, params);
    return Number(rows[0]?.total ?? 0);
  }
  function num(value) {
    return Number(value ?? 0);
  }
  const dashboardCache = dashboardState.cache;
  const DASHBOARD_CACHE_TTL_MS = 60000;

  return {
    attention: (input) =>
      workflowResult(input, async (reply) => {
        const attention = await loadDashboardAttention(
          queryRows,
          input.session.user.id,
          appTodayIso(),
        );
        reply
          .set('Cache-Control', 'private, no-store')
          .json({ ok: true, attention });
      }),
    overview: (input) =>
      workflowResult(input, async (reply) => {
        try {
          const userId = input.session.user.id;
          const revisionAtStart = dashboardState.revision;
          const periodoInput = String(input.query.periodo ?? 'todos');
          const periodoRawCache = ['mes', 'anterior'].includes(periodoInput)
            ? periodoInput
            : 'todos';
          const cacheKey = `${userId}:${periodoRawCache}`;
          const cached = dashboardCache.get(cacheKey);
          const today = appTodayIso();
          // Pagamentos e envios podem mudar no worker, sem um POST no painel.
          // As pendências são consultadas mesmo quando os gráficos usam cache.
          const attention = await loadDashboardAttention(
            queryRows,
            userId,
            today,
          );
          if (
            cached &&
            cached.expiresAt > Date.now() &&
            cached.date === today
          ) {
            return reply.render('pages/dashboard', {
              ...cached.payload,
              attention,
            });
          }
          const year = Number(today.slice(0, 4));
          const month = Number(today.slice(5, 7));
          const dayOfMonth = Number(today.slice(8, 10));
          const daysInMonth = new Date(year, month, 0).getDate();
          const clientesAcessos = await queryRows(
            `SELECT servidor, vencimento, status, plano_adicional FROM clientes
        WHERE user_id = :userId AND arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste'`,
            { userId },
          );
          const acessos = resumirAcessos(clientesAcessos, today);
          const [
            totalsRows,
            financeirasRows,
            planosCount,
            servidoresCount,
            proximos,
            atrasados,
            serieFinanceira,
            serieNovos,
            vencimentosRows,
          ] = await Promise.all([
            // Contagens de clientes/vencimentos — vêm da tabela de clientes.
            queryRows(
              // Vencidos só conta clientes Ativos (mesmo critério da tela de Clientes —
              // statusByVencimento trata 'Inativo' como categoria separada). Antes
              // inativos vencidos infláva o card "Vencidos" do dashboard sem aparecer
              // no badge vermelho da listagem.
              `SELECT
            COUNT(*) AS clientesTotal,
            -- Ativo em dia = todas as contas em dia; vencido = alguma conta vencida.
            COALESCE(SUM(status = 'Ativo' AND vencimento >= :today
              AND (plano_adicional IS NULL OR CAST(JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.vencimento')) AS DATE) >= :today)), 0) AS ativos,
            COALESCE(SUM(status = 'Ativo' AND (vencimento < :today
              OR CAST(JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.vencimento')) AS DATE) < :today)), 0) AS vencidos,
            COALESCE(SUM(valor), 0) AS receitaPrevista
          FROM clientes
          WHERE user_id = :userId AND arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste'`,
              { userId, today },
            ),
            // Valores financeiros vêm exclusivamente da tabela de transações
            // (cadastros + renovações com pagamento). Cadastros sem pagamento não
            // geram transação — então não inflam receita/custo aqui.
            queryRows(
              `SELECT
            COALESCE(SUM(CASE WHEN DATE(data) = :today THEN valor_venda ELSE 0 END), 0) AS recebidoHoje,
            COALESCE(SUM(CASE WHEN DATE(data) = :today THEN custo ELSE 0 END), 0) AS custoHoje,
            COALESCE(SUM(CASE WHEN YEAR(data) = YEAR(:today) AND MONTH(data) = MONTH(:today) THEN valor_venda ELSE 0 END), 0) AS recebidoMes,
            COALESCE(SUM(CASE WHEN YEAR(data) = YEAR(:today) AND MONTH(data) = MONTH(:today) THEN custo ELSE 0 END), 0) AS custoMes,
            COALESCE(SUM(CASE WHEN YEAR(data) = YEAR(DATE_SUB(:today, INTERVAL 1 MONTH)) AND MONTH(data) = MONTH(DATE_SUB(:today, INTERVAL 1 MONTH)) THEN valor_venda ELSE 0 END), 0) AS recebidoMesAnterior,
            COALESCE(SUM(CASE WHEN YEAR(data) = YEAR(DATE_SUB(:today, INTERVAL 1 MONTH)) AND MONTH(data) = MONTH(DATE_SUB(:today, INTERVAL 1 MONTH)) THEN custo ELSE 0 END), 0) AS custoMesAnterior
          FROM transacoes
          WHERE user_id = :userId`,
              { userId, today },
            ),
            count(
              'SELECT COUNT(*) AS total FROM planos WHERE user_id = :userId',
              {
                userId,
              },
            ),
            count(
              'SELECT COUNT(*) AS total FROM servidores WHERE user_id = :userId',
              { userId },
            ),
            queryRows(
              `SELECT id, nome, telefone, vencimento, plano, valor, COALESCE(status, 'Ativo') AS status, DATEDIFF(vencimento, :today) AS dias,
                conta, servidor, duasContas, mesmoServidor
           FROM ${contasSql} WHERE arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste' AND vencimento >= :today
          ORDER BY vencimento ASC, nome ASC, conta ASC LIMIT 8`,
              { userId, today },
            ),
            queryRows(
              `SELECT id, nome, telefone, vencimento, plano, valor, DATEDIFF(vencimento, :today) AS dias,
                conta, servidor, duasContas, mesmoServidor
           FROM ${contasSql} WHERE arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste' AND vencimento < :today
          ORDER BY vencimento DESC, nome ASC, conta ASC LIMIT 8`,
              { userId, today },
            ),
            // Série diária do mês atual — também vem de transações para refletir
            // exatamente o que aparece na aba "Transações de Clientes".
            queryRows(
              `SELECT DAY(data) AS dia, COALESCE(SUM(valor_venda), 0) AS receita, COALESCE(SUM(custo), 0) AS custo
           FROM transacoes
          WHERE user_id = :userId AND YEAR(data) = YEAR(:today) AND MONTH(data) = MONTH(:today)
          GROUP BY DAY(data) ORDER BY dia`,
              { userId, today },
            ),
            queryRows(
              // created_at é UTC; subtrai 3h pra cair em SP antes de agrupar por dia/mês,
              // senão clientes cadastrados de noite caem no dia errado no gráfico.
              // Usa `+ INTERVAL -3 HOUR` (sempre disponível) em vez de CONVERT_TZ — esse
              // último depende das tabelas de timezone estarem carregadas e retorna NULL
              // se não estiverem, zerando o gráfico sem aviso.
              `SELECT DAY(created_at + INTERVAL -3 HOUR) AS dia, COUNT(*) AS total
           FROM clientes
          WHERE user_id = :userId
            AND arquivado = 0
            AND COALESCE(status, 'Ativo') <> 'Teste'
            AND YEAR(created_at + INTERVAL -3 HOUR) = YEAR(:today)
            AND MONTH(created_at + INTERVAL -3 HOUR) = MONTH(:today)
          GROUP BY dia ORDER BY dia`,
              { userId, today },
            ),
            // Vencimentos por conta: um cliente com duas contas conta duas vezes.
            queryRows(
              `SELECT
            COALESCE(SUM(vencimento = :today), 0) AS venceHoje,
            COALESCE(SUM(CASE WHEN vencimento = :today THEN valor ELSE 0 END), 0) AS venceHojeValor,
            COALESCE(SUM(vencimento = DATE_ADD(:today, INTERVAL 1 DAY)), 0) AS venceAmanha,
            COALESCE(SUM(CASE WHEN vencimento = DATE_ADD(:today, INTERVAL 1 DAY) THEN valor ELSE 0 END), 0) AS venceAmanhaValor,
            COALESCE(SUM(vencimento = DATE_SUB(:today, INTERVAL 1 DAY)), 0) AS venceuOntem,
            COALESCE(SUM(CASE WHEN vencimento = DATE_SUB(:today, INTERVAL 1 DAY) THEN valor ELSE 0 END), 0) AS venceuOntemValor
          FROM ${contasSql}
          WHERE arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste'`,
              { userId, today },
            ),
          ]);
          const raw = { ...(totalsRows[0] ?? {}), ...(vencimentosRows[0] ?? {}) };
          for (const item of [...proximos, ...atrasados])
            item.conta = rotuloConta(item);
          const fin = financeirasRows[0] ?? {};
          const recebidoHoje = num(fin.recebidoHoje),
            custoHoje = num(fin.custoHoje);
          const recebidoMes = num(fin.recebidoMes),
            custoMes = num(fin.custoMes);
          const recebidoMesAnterior = num(fin.recebidoMesAnterior),
            custoMesAnterior = num(fin.custoMesAnterior);
          const stats = {
            clientesTotal: num(raw.clientesTotal),
            ativos: num(raw.ativos),
            vencidos: num(raw.vencidos),
            servidoresCount,
            planosCount,
            receitaPrevista: num(raw.receitaPrevista),
            vencimentos: {
              hoje: {
                total: num(raw.venceHoje),
                valor: num(raw.venceHojeValor),
              },
              amanha: {
                total: num(raw.venceAmanha),
                valor: num(raw.venceAmanhaValor),
              },
              ontem: {
                total: num(raw.venceuOntem),
                valor: num(raw.venceuOntemValor),
              },
            },
            receitaCusto: {
              hoje: {
                receita: recebidoHoje,
                custo: custoHoje,
                lucro: recebidoHoje - custoHoje,
              },
              mes: {
                receita: recebidoMes,
                custo: custoMes,
                lucro: recebidoMes - custoMes,
              },
              mesAnterior: {
                receita: recebidoMesAnterior,
                custo: custoMesAnterior,
                lucro: recebidoMesAnterior - custoMesAnterior,
              },
            },
            financeiro: {
              recebidoHoje,
              recebidoMes,
              recebidoMesAnterior,
              projecao:
                recebidoMes > 0 && dayOfMonth > 0
                  ? (recebidoMes / dayOfMonth) * daysInMonth
                  : 0,
              variacaoMes:
                recebidoMesAnterior > 0
                  ? Math.round(
                      ((recebidoMes - recebidoMesAnterior) /
                        recebidoMesAnterior) *
                        100,
                    )
                  : 0,
            },
          };
          const ativosPercent = stats.clientesTotal
            ? Math.round((stats.ativos / stats.clientesTotal) * 100)
            : 0;
          const vencidosPercent = stats.clientesTotal
            ? Math.round((stats.vencidos / stats.clientesTotal) * 100)
            : 0;
          // Séries diárias (1..dia atual) preenchendo zeros.
          const labels = [];
          const serieReceita = [];
          const serieCusto = [];
          const serieLucro = [];
          const serieNovosClientes = [];
          const mapaFin = new Map<number, { receita: number; custo: number }>(
            serieFinanceira.map((r) => [
              num(r.dia),
              { receita: num(r.receita), custo: num(r.custo) },
            ]),
          );
          const mapaNovos = new Map(
            serieNovos.map((r) => [num(r.dia), num(r.total)]),
          );
          const mm = String(month).padStart(2, '0');
          for (let d = 1; d <= dayOfMonth; d += 1) {
            labels.push(`${String(d).padStart(2, '0')}/${mm}`);
            const fin = mapaFin.get(d) ?? { receita: 0, custo: 0 };
            serieReceita.push(fin.receita);
            serieCusto.push(fin.custo);
            serieLucro.push(fin.receita - fin.custo);
            serieNovosClientes.push(mapaNovos.get(d) ?? 0);
          }
          const novosNoMes = serieNovosClientes.reduce((a, b) => a + b, 0);
          // ---- Distribuição (base de clientes não-arquivados, filtrável por vencimento via ?periodo=) ----
          const periodoRaw = String(input.query.periodo ?? 'todos');
          const periodo =
            periodoRaw === 'mes' || periodoRaw === 'anterior'
              ? periodoRaw
              : 'todos';
          const vencCond = (p) =>
            periodo === 'mes'
              ? ` AND YEAR(${p}vencimento) = YEAR(:today) AND MONTH(${p}vencimento) = MONTH(:today)`
              : periodo === 'anterior'
                ? ` AND YEAR(${p}vencimento) = YEAR(DATE_SUB(:today, INTERVAL 1 MONTH)) AND MONTH(${p}vencimento) = MONTH(DATE_SUB(:today, INTERVAL 1 MONTH))`
                : '';
          const dateWhere = `AND arquivado = 0 AND COALESCE(status, 'Ativo') <> 'Teste'${vencCond('')}`;
          // Filtro equivalente para a tabela de transações: usa a coluna `data` (data do pagamento).
          const txDateWhere =
            periodo === 'mes'
              ? ' AND YEAR(data) = YEAR(:today) AND MONTH(data) = MONTH(:today)'
              : periodo === 'anterior'
                ? ' AND YEAR(data) = YEAR(DATE_SUB(:today, INTERVAL 1 MONTH)) AND MONTH(data) = MONTH(DATE_SUB(:today, INTERVAL 1 MONTH))'
                : '';
          const [
            formasRows,
            planosRows,
            indicacoesRows,
            dispositivosRows,
            aplicativosRows,
            servidoresPerf,
            telefonesRows,
          ] = await Promise.all([
            queryRows(
              // Formas de pagamento agora vêm da tabela de transações: cada cadastro/renovação
              // com pagamento gerou um registro, então é a fonte exata.
              `SELECT COALESCE(NULLIF(TRIM(forma_pagamento), ''), 'Não informado') AS rotulo,
                COUNT(*) AS total, COALESCE(SUM(valor_venda), 0) AS valor
           FROM transacoes
          WHERE user_id = :userId ${txDateWhere}
            AND forma_pagamento IS NOT NULL AND TRIM(forma_pagamento) <> ''
          GROUP BY rotulo ORDER BY valor DESC, total DESC LIMIT 8`,
              { userId, today },
            ),
            queryRows(
              `SELECT COALESCE(NULLIF(TRIM(plano), ''), 'Sem plano') AS rotulo,
                COUNT(*) AS total, COALESCE(SUM(valor), 0) AS valor
           FROM clientes WHERE user_id = :userId ${dateWhere}
          GROUP BY rotulo ORDER BY total DESC LIMIT 8`,
              { userId, today },
            ),
            // Indicações: quem mais indicou ("Indicado por" no cadastro). Sem
            // nenhuma, mostra a captação, como antes.
            (async () => {
              const indicadores = await queryRows(
                `SELECT i.nome AS rotulo, COUNT(*) AS total, 0 AS valor
             FROM clientes c
             JOIN clientes i ON i.id = c.indicado_por AND i.user_id = c.user_id
            WHERE c.user_id = :userId AND c.arquivado = 0
              AND COALESCE(c.status, 'Ativo') <> 'Teste'${vencCond('c.')}
            GROUP BY i.id, i.nome ORDER BY total DESC, i.nome ASC LIMIT 8`,
                { userId, today },
              );
              if (indicadores.length) return indicadores;
              return queryRows(
                `SELECT COALESCE(NULLIF(TRIM(captacao), ''), 'Não informado') AS rotulo,
                COUNT(*) AS total, 0 AS valor
           FROM clientes
          WHERE user_id = :userId ${dateWhere} AND captacao IS NOT NULL AND TRIM(captacao) <> ''
          GROUP BY rotulo ORDER BY total DESC LIMIT 8`,
                { userId, today },
              );
            })(),
            queryRows(
              `SELECT COALESCE(NULLIF(TRIM(dispositivo), ''), 'Não informado') AS rotulo,
                COUNT(*) AS total, 0 AS valor
           FROM clientes
          WHERE user_id = :userId ${dateWhere} AND dispositivo IS NOT NULL AND TRIM(dispositivo) <> ''
          GROUP BY rotulo ORDER BY total DESC LIMIT 8`,
              { userId, today },
            ),
            queryRows(
              `SELECT COALESCE(NULLIF(TRIM(aplicativo), ''), 'Não informado') AS rotulo,
                COUNT(*) AS total, 0 AS valor
           FROM clientes
          WHERE user_id = :userId ${dateWhere} AND aplicativo IS NOT NULL AND TRIM(aplicativo) <> ''
          GROUP BY rotulo ORDER BY total DESC LIMIT 8`,
              { userId, today },
            ),
            queryRows(
              // Performance por servidor agora vem da tabela de transações: soma direta de
              // valor_venda e custo agrupado por servidor. "total" = quantidade de clientes
              // distintos com transação no período (mais útil que nº de transações).
              `SELECT COALESCE(NULLIF(TRIM(servidor), ''), 'Sem servidor') AS servidor,
                COUNT(DISTINCT COALESCE(cliente_id, CONCAT('_', id))) AS total,
                COALESCE(SUM(valor_venda), 0) AS faturamento,
                COALESCE(SUM(custo), 0) AS custo
           FROM transacoes
          WHERE user_id = :userId ${txDateWhere}
          GROUP BY servidor ORDER BY faturamento DESC, total DESC LIMIT 8`,
              { userId, today },
            ),
            queryRows(
              `SELECT telefone FROM clientes WHERE user_id = :userId ${dateWhere}`,
              { userId, today },
            ),
          ]);
          const formasTotalValor = formasRows.reduce(
            (a, r) => a + num(r.valor),
            0,
          );
          const formasPagamento = formasRows.map((r) => ({
            rotulo: r.rotulo,
            total: num(r.total),
            valor: num(r.valor),
            percent: formasTotalValor
              ? Math.round((num(r.valor) / formasTotalValor) * 100)
              : 0,
          }));
          const planosTotalCli = planosRows.reduce(
            (a, r) => a + num(r.total),
            0,
          );
          const planosDist = planosRows.map((r) => ({
            rotulo: r.rotulo,
            total: num(r.total),
            percent: planosTotalCli
              ? Math.round((num(r.total) / planosTotalCli) * 100)
              : 0,
          }));
          const indicTotal = indicacoesRows.reduce(
            (a, r) => a + num(r.total),
            0,
          );
          const indicacoes = indicacoesRows.map((r) => ({
            rotulo: r.rotulo,
            total: num(r.total),
            percent: indicTotal
              ? Math.round((num(r.total) / indicTotal) * 100)
              : 0,
          }));
          const dispTotal = dispositivosRows.reduce(
            (a, r) => a + num(r.total),
            0,
          );
          const topDispositivos = dispositivosRows.map((r) => ({
            rotulo: r.rotulo,
            total: num(r.total),
            percent: dispTotal
              ? Math.round((num(r.total) / dispTotal) * 100)
              : 0,
          }));
          const appTotal = aplicativosRows.reduce(
            (a, r) => a + num(r.total),
            0,
          );
          const topAplicativos = aplicativosRows.map((r) => ({
            rotulo: r.rotulo,
            total: num(r.total),
            percent: appTotal ? Math.round((num(r.total) / appTotal) * 100) : 0,
          }));
          const itensServidor = servidoresPerf.map((s) => {
            const faturamento = num(s.faturamento),
              custo = num(s.custo);
            const lucro = faturamento - custo;
            return {
              servidor: s.servidor,
              total: num(s.total),
              faturamento,
              custo,
              lucro,
              margem: faturamento ? Math.round((lucro / faturamento) * 100) : 0,
              custoPercent: faturamento
                ? Math.max(0, Math.round((custo / faturamento) * 100))
                : 0,
              lucroPercent: faturamento
                ? Math.max(0, Math.round((lucro / faturamento) * 100))
                : 0,
            };
          });
          const totalFat = itensServidor.reduce((a, s) => a + s.faturamento, 0);
          const totalCusto = itensServidor.reduce((a, s) => a + s.custo, 0);
          const totalLucro = totalFat - totalCusto;
          const performance = {
            faturamento: totalFat,
            custo: totalCusto,
            lucro: totalLucro,
            margem: totalFat ? Math.round((totalLucro / totalFat) * 100) : 0,
            itens: itensServidor,
          };
          // Geo derivada do DDD do telefone.
          const estadosMap: Record<string, any> = {};
          const paisesMap: Record<string, any> = {};
          for (const r of telefonesRows) {
            const uf = ufFromTelefone(r.telefone);
            if (uf) estadosMap[uf] = (estadosMap[uf] ?? 0) + 1;
            const pais = paisFromTelefone(r.telefone);
            if (pais) paisesMap[pais] = (paisesMap[pais] ?? 0) + 1;
          }
          const estadosTop = Object.entries(estadosMap)
            .map(([uf, total]) => ({ uf, nome: UF_NOME[uf] ?? uf, total }))
            .sort((a, b) => b.total - a.total);
          const paisesTop = Object.entries(paisesMap)
            .map(([code, total]) => ({
              code,
              nome: PAIS_NOME[code] ?? code,
              total,
            }))
            .sort((a, b) => b.total - a.total);
          const estados = {
            total: estadosTop.reduce((a, e) => a + e.total, 0),
            top: estadosTop,
          };
          const paises = {
            total: paisesTop.reduce((a, p) => a + p.total, 0),
            top: paisesTop,
          };
          const payload = {
            title: 'Dashboard',
            attention,
            stats,
            acessos,
            ativosPercent,
            vencidosPercent,
            proximos,
            atrasados,
            periodo,
            formasPagamento,
            planosDist,
            indicacoes,
            topDispositivos,
            topAplicativos,
            performance,
            estados,
            paises,
            novosNoMes,
            chart: JSON.stringify({
              labels,
              receita: serieReceita,
              custo: serieCusto,
              lucro: serieLucro,
              novos: serieNovosClientes,
            }),
            geo: JSON.stringify({ estados: estadosMap, paises: paisesMap }),
          };
          for (const [key, entry] of dashboardCache) {
            if (entry.expiresAt <= Date.now()) dashboardCache.delete(key);
          }
          if (dashboardCache.size >= 1000)
            dashboardCache.delete(dashboardCache.keys().next().value);
          // Queries started before a write must not restore stale cached data.
          if (revisionAtStart === dashboardState.revision) {
            dashboardCache.set(cacheKey, {
              date: today,
              expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS,
              payload,
            });
          }
          reply.render('pages/dashboard', {
            ...payload,
          });
        } catch (error) {
          raiseWorkflowError(error);
        }
      }),
  };
}
