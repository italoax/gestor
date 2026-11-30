'use client';
import Link from 'next/link';
import { useRef } from 'react';
import {
  DashboardIcon as Icon,
  useDashboardMotion,
} from './DashboardMotion.tsx';
import { formatMoney } from '../../../../shared/format.ts';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { GeographyMap, SeriesChart } from './DashboardCharts.tsx';
import { DashboardAttention } from './DashboardAttention.tsx';
import { DashboardUpcoming } from './DashboardUpcoming.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';

const width = (value) => `${Math.max(0, Math.min(100, Number(value) || 0))}%`;
function Distribution({
  title,
  items,
  money = false,
  empty,
  icon = 'chart',
  context,
}: {
  title?: React.ReactNode;
  items?: any;
  money?: boolean;
  empty?: any;
  icon?: string;
  context?: string;
}) {
  return (
    <div className="dist-card dash-motion-card" data-dash-reveal>
      <div className="dist-head spread">
        <span className="dash-distribution-title">
          <Icon name={icon} />
          {title}
        </span>
        <span className="dist-total">
          Total:{' '}
          <strong>
            {money
              ? formatMoney(
                  items.reduce((sum, item) => sum + Number(item.valor || 0), 0),
                )
              : items.reduce((sum, item) => sum + Number(item.total || 0), 0)}
          </strong>
        </span>
      </div>
      {context && <p className="dash-period-context">{context}</p>}
      {items.length ? (
        <div className="bar-list">
          {items.map((item, index) => (
            <div className="bar-item" key={index}>
              <div className="bar-item-head">
                <span>{item.rotulo}</span>
                <strong>
                  {money ? formatMoney(item.valor) : item.total}{' '}
                  <em>{item.percent}%</em>
                </strong>
              </div>
              <div className="meter">
                <i className="c-blue" style={{ width: width(item.percent) }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="dist-empty tall">
          {empty}
          <Link href={money ? '/transacoes' : '/clientes'} prefetch={false}>
            {money ? 'Consultar transações' : 'Consultar clientes'}
          </Link>
        </div>
      )}
    </div>
  );
}
export function DashboardScreen({ data }: { data?: any }) {
  const { stats, acessos, chart, performance } = data;
  const period = data.periodo === 'mes' ? 'neste mês' : data.periodo === 'anterior' ? 'no mês anterior' : 'em todos os períodos';
  const clientPeriod = `Clientes com vencimento ${period}`;
  const paymentPeriod = `Pagamentos recebidos ${period}`;
  const dashboard = useRef<HTMLDivElement>(null);
  useDashboardMotion(dashboard);
  return (
    <NativePanel data={data} path="/dashboard">
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/native-dashboard.css')}
        precedence="panel"
      />
      <div
        className="container dash"
        data-react-page="dashboard"
        ref={dashboard}
      >
        <DashboardAttention data={data.attention} />
        <DashboardUpcoming items={data.proximos} />
        <div className="ui-summary ui-summary-4">
          {[
            [
              'Ativos',
              stats.ativos,
              `${data.ativosPercent}% da base`,
              'green',
              'users',
              '/clientes?situacao=ativos',
            ],
            [
              'Vencidos',
              stats.vencidos,
              `${data.vencidosPercent}% da carteira`,
              'red',
              'warning',
              '/clientes?situacao=vencidos',
            ],
            [
              'Total de Clientes',
              stats.clientesTotal,
              'Cada cadastro conta uma vez',
              'blue',
              'users',
              '/clientes',
            ],
            [
              'Servidores',
              stats.servidoresCount,
              'Painéis cadastrados',
              'purple',
              'server',
              '/servidores',
            ],
          ].map(([label, value, foot, color, icon, href]) => (
            <Link
              className={`stat-box accent-${color} dash-action-link dash-motion-card`}
              data-dash-reveal
              key={label}
              href={href}
              prefetch={false}
              aria-label={`${label}: ${value}. Ver ${label === 'Servidores' ? 'servidores' : 'clientes'}.`}
            >
              <div>
                <span className="stat-label">{label}</span>
                <strong className="stat-value" data-dash-number>
                  {value}
                </strong>
                <small className="stat-foot">{foot}</small>
              </div>
              <div className="stat-icon">
                <Icon name={icon} />
              </div>
            </Link>
          ))}
        </div>
        <section className="dash-section">
          <h2 className="dash-section-title">
            <Icon name="money" /> Resumo financeiro
          </h2>
          <div className="rc-grid">
            {[
              ['Hoje', 'hoje'],
              ['Mês atual até hoje', 'mes'],
              ['Mês anterior completo', 'mesAnterior'],
            ].map(([label, key]) => (
              <div
                className="rc-card dash-motion-card"
                key={key}
                data-dash-reveal
              >
                <div className="rc-head">
                  <Icon name="money" /> {label}
                </div>
                {[
                  ['receita', 'Recebido'],
                  ['custo', 'Custo'],
                  ['lucro', 'Lucro'],
                ].map(([field, title]) => (
                  <div
                    className={`rc-row ${field === 'lucro' ? 'total' : ''}`}
                    key={field}
                  >
                    <span>{title}</span>
                    <strong
                      data-dash-number
                      data-value-tone={
                        field === 'custo' ||
                        Number(stats.receitaCusto[key][field]) < 0
                          ? 'negative'
                          : 'positive'
                      }
                    >
                      {formatMoney(stats.receitaCusto[key][field])}
                    </strong>
                  </div>
                ))}
              </div>
            ))}
          </div>
        <div className="dash-financial-context">
          <p><strong>Projeção do mês: {formatMoney(stats.financeiro.projecao)}</strong><span>Estimativa baseada no recebido até hoje.</span></p>
          <p>{Number(stats.financeiro.recebidoMesAnterior) > 0 ? <><strong className={stats.financeiro.variacaoMes >= 0 ? 'pos' : 'neg'}>{stats.financeiro.variacaoMes}%</strong><span>Mês atual até hoje comparado ao mês anterior completo.</span></> : <span>Sem recebimentos no mês anterior para comparar.</span>}</p>
        </div>
        </section>
        <details className="dash-analysis">
          <summary><Icon name="clock" /><span>Resumo de vencimentos<small>Acesso principal de clientes ativos e inativos</small></span></summary>
          <div className="venc-grid">
            {[
              ['Vence Hoje', 'hoje', 'yellow'],
              ['Vence Amanhã', 'amanha', 'blue'],
              ['Venceu Ontem', 'ontem', 'red'],
            ].map(([label, key, color]) => (
              <Link
                className={`venc-card accent-${color} dash-action-link dash-motion-card`}
                data-dash-reveal
                key={key}
                href={`/clientes?vencimento=${key}`}
                prefetch={false}
                aria-label={`${label}: ${stats.vencimentos[key].total} clientes. Ver clientes.`}
              >
                <span className="venc-label">
                  <Icon name="calendar" /> {label}
                </span>
                <strong className="venc-value" data-dash-number>
                  {stats.vencimentos[key].total}
                </strong>
                <small>{formatMoney(stats.vencimentos[key].valor)}</small>
                <span className="dash-action-hint">
                  Ver clientes <span aria-hidden="true">→</span>
                </span>
              </Link>
            ))}
          </div>
        </details>
        {acessos && (
          <details className="dash-analysis">
            <summary><Icon name="server" /><span>Acessos por servidor<small>Clientes, acessos principais e adicionais</small></span></summary>
          <section className="dash-access">
            <div className="dash-access-overview">
              <div className="dash-access-main">
                <span>Clientes cadastrados</span>
                <strong data-dash-number>{acessos.clientes}</strong>
                <small>
                  <b>{acessos.comUm}</b> com 1 acesso <span>·</span>{' '}
                  <b>{acessos.comDois}</b> com 2 acessos
                </small>
              </div>
              <div className="dash-access-main">
                <span>Total de acessos</span>
                <strong className="dash-access-total" data-dash-number>
                  {acessos.total}
                </strong>
                <small>
                  {acessos.clientes} principais + {acessos.comDois} adicionais
                </small>
              </div>
            </div>
            <div className="dash-access-status">
              <span className="is-active">
                <i />
                <b>{acessos.ativos}</b> ativos
              </span>
              <span className="is-expired">
                <i />
                <b>{acessos.vencidos}</b> vencidos
              </span>
            </div>
            <div className="dash-access-servers">
              <div className="dash-access-row dash-access-labels">
                <span>Servidor</span>
                <span>Acessos</span>
                <span>Ativos</span>
                <span>Vencidos</span>
              </div>
              {acessos.servidores.map((server, index) => (
                <div className="dash-access-row" key={index}>
                  <strong className="dash-access-name">{server.nome}</strong>
                  {[
                    ['total', 'Acessos', ''],
                    ['ativos', 'Ativos', 'pos'],
                    ['vencidos', 'Vencidos', 'neg'],
                  ].map(([key, label, color]) => (
                    <span key={key} data-label={label} className={color}>
                      <b>{server[key]}</b>
                    </span>
                  ))}
                </div>
              ))}
              {!acessos.servidores.length && (
                <p className="muted dash-access-empty">
                  Nenhum acesso cadastrado.
                </p>
              )}
            </div>
            <p className="dash-access-note">
              Cada cliente conta uma vez. Cada acesso tem seu próprio
              vencimento.
            </p>
          </section>
          </details>
        )}
        <details className="dash-analysis">
          <summary><Icon name="chart" /><span>Gráficos do mês atual<small>Faturamento, custo, lucro e novos clientes por dia</small></span></summary>
          <div className="chart-grid">
            <div className="chart-card dash-motion-card" data-dash-reveal>
              <div className="chart-head">
                <strong>
                  <Icon name="chart" /> Faturamento x Custo x Lucro
                </strong>
              </div>
              <SeriesChart
                title="Faturamento, custo e lucro por dia"
                money
                labels={chart.labels}
                series={[
                  {
                    label: 'Faturamento',
                    values: chart.receita,
                    color: 'var(--chart-1)',
                  },
                  {
                    label: 'Custo',
                    values: chart.custo,
                    color: 'var(--chart-2)',
                  },
                  {
                    label: 'Lucro',
                    values: chart.lucro,
                    color: 'var(--chart-3)',
                  },
                ]}
              />
            </div>
            <div className="chart-card dash-motion-card" data-dash-reveal>
              <div className="chart-head">
                <strong>
                  <Icon name="users" /> Novos Clientes
                </strong>
                <span className="chart-tag">{data.novosNoMes} este mês</span>
              </div>
              <SeriesChart
                title="Novos clientes por dia"
                labels={chart.labels}
                series={[
                  {
                    label: 'Novos clientes',
                    values: chart.novos,
                    color: 'var(--chart-4)',
                  },
                ]}
              />
            </div>
          </div>
        </details>
        <details id="dashboard-distribution" className="dash-analysis dist-section" open={Boolean(data.distributionExpanded || data.periodo !== 'todos')}>
          <summary><Icon name="package" /><span>Distribuição de clientes e pagamentos<small>Aplicativos, planos, regiões e resultados por servidor</small></span></summary>
          <div className="dist-section-head">
            <p className="dash-period-help" id="dash-period-help">Este filtro altera apenas a distribuição. Os resumos e gráficos acima mantêm seus próprios períodos.</p>
            <form method="get" action="/dashboard#dashboard-distribution" className="dist-period">
              <input type="hidden" name="distribuicao" value="aberta" />
              <label className="dist-period-label" htmlFor="dash-distribution-period">Período da distribuição</label>
              <select
                id="dash-distribution-period"
                name="periodo"
                aria-describedby="dash-period-help"
                defaultValue={data.periodo}
                onChange={(event) => event.currentTarget.form.requestSubmit()}
              >
                <option value="mes">Este Mês</option>
                <option value="anterior">Mês Anterior</option>
                <option value="todos">Todos</option>
              </select>
            </form>
          </div>
          <div className="dist-grid">
            <Distribution
              title="Top Aplicativos"
              context={clientPeriod}
              icon="phone"
              items={data.topAplicativos}
              empty="Sem dados de aplicativos"
            />
            <Distribution
              title="Top Dispositivos"
              context={clientPeriod}
              icon="monitor"
              items={data.topDispositivos}
              empty="Sem dados de dispositivos"
            />
            <Distribution
              title="Formas de Pagamento"
              context={paymentPeriod}
              icon="card"
              items={data.formasPagamento}
              money
              empty="Sem transações registradas"
            />
            <Distribution
              title="Distribuição de Planos"
              context={clientPeriod}
              icon="package"
              items={data.planosDist}
              empty="Sem dados de planos"
            />
            <div className="dist-card dash-motion-card" data-dash-reveal>
              <div className="dist-head spread">
                <span className="dash-distribution-title">
                  <Icon name="server" />
                  Performance por Servidor
                </span>
                <span className="dist-total">
                  {performance.itens.reduce(
                    (sum, item) => sum + Number(item.total || 0),
                    0,
                  )}{' '}
                  clientes
                </span>
              </div>
              <p className="dash-period-context">{paymentPeriod}</p>
              {performance.itens.length ? (
                <>
                  <div className="dash-performance-totals">
                    {[
                      ['Faturamento', 'faturamento', 'fat'],
                      ['Custo', 'custo', 'cost'],
                      ['Lucro', 'lucro', 'profit'],
                    ].map(([label, key, color]) => (
                      <div className={`dash-performance-total ${color}`} key={key}>
                        <span>{label}</span>
                        <strong
                          data-value-tone={
                            key === 'custo' || Number(performance[key]) < 0
                              ? 'negative'
                              : 'positive'
                          }
                        >
                          {formatMoney(performance[key])}
                        </strong>
                      </div>
                    ))}
                  </div>
                  <div className="perf-list">
                    {performance.itens.map((item, index) => (
                      <div className="perf-row" key={index}>
                        <div className="perf-row-head">
                          <span className="perf-name">
                            <Icon name="monitor" /> {item.servidor}{' '}
                            <em>{item.total} cli.</em>
                          </span>
                          <span className="perf-vals">
                            <b>Fat.</b> {formatMoney(item.faturamento)}{' '}
                            <b>Custo</b> {formatMoney(item.custo)} <b>Lucro</b>{' '}
                            {formatMoney(item.lucro)}{' '}
                            <span
                              className={`perf-margin ${item.margem >= 0 ? 'pos' : 'neg'}`}
                            >
                              {item.margem >= 0 ? '↗' : '↘'} {item.margem}%
                            </span>
                          </span>
                        </div>
                        <div className="meter split">
                          <i
                            className="c-green"
                            style={{ width: width(item.lucroPercent) }}
                          />
                          <i
                            className="c-red"
                            style={{ width: width(item.custoPercent) }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="perf-legend">
                    <span>
                      <i className="dot c-green" /> Lucro
                    </span>
                    <span>
                      <i className="dot c-red" /> Custo
                    </span>
                  </div>
                </>
              ) : (
                <div className="dist-empty tall">Sem dados de servidores</div>
              )}
            </div>
            <Distribution
              title="Top Indicações"
              context={clientPeriod}
              icon="users"
              items={data.indicacoes}
              empty="Nenhuma indicação registrada"
            />
            <GeographyMap kind="estados" data={data.estados} periodLabel={clientPeriod} />
            <GeographyMap kind="paises" data={data.paises} periodLabel={clientPeriod} />
          </div>
        </details>
      </div>
    </NativePanel>
  );
}
