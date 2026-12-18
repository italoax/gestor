'use client';
import Link from 'next/link';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { formatDateBr, formatMoney } from '../../../../shared/format.ts';

const percent = (value: number) => `${value}%`;

function Section({
  id,
  title,
  hint,
  actions,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rel-section" id={id} aria-labelledby={`${id}-titulo`}>
      <header className="rel-section-head">
        <div>
          <h2 id={`${id}-titulo`}>{title}</h2>
          {hint && <p className="muted">{hint}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'green' | 'red' | 'blue' }) {
  return (
    <div className={`rel-stat${tone ? ` is-${tone}` : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small className="muted">{note}</small>}
    </div>
  );
}

function Forecast({ previsao }: { previsao: any }) {
  const maior = Math.max(1, ...previsao.faixas.map((faixa) => faixa.valor));
  return (
    <Section
      id="previsao"
      title="Previsão de caixa"
      hint="Quanto deve entrar se todos renovarem, pelos vencimentos dos próximos 30 dias."
    >
      <div className="rel-stats">
        <Stat label="Próximos 30 dias" value={formatMoney(previsao.total)} note={`${previsao.contas} conta(s) vencendo`} tone="blue" />
        <Stat label="Em atraso (até 30 dias)" value={formatMoney(previsao.atraso.valor)} note={`${previsao.atraso.contas} conta(s) sem renovar`} tone="red" />
      </div>
      <ul className="rel-bars">
        {previsao.faixas.map((faixa) => (
          <li key={faixa.rotulo}>
            <span className="rel-bar-label">{faixa.rotulo}</span>
            <span className="rel-bar-track" aria-hidden="true">
              <span className="rel-bar-fill" style={{ width: `${(faixa.valor / maior) * 100}%` }} />
            </span>
            <span className="rel-bar-value">
              {formatMoney(faixa.valor)} <small className="muted">· {faixa.contas}</small>
            </span>
          </li>
        ))}
      </ul>
      {previsao.proximos.length > 0 && (
        <details className="rel-details">
          <summary>Quem vence nos próximos 7 dias ({previsao.proximos.length})</summary>
          <table className="rel-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Servidor</th>
                <th>Vencimento</th>
                <th className="num">Valor</th>
              </tr>
            </thead>
            <tbody>
              {previsao.proximos.map((item, index) => (
                <tr key={`${item.clienteId}-${index}`}>
                  <td>{item.nome}</td>
                  <td>{item.servidor || '—'}</td>
                  <td>{item.dias === 0 ? 'Hoje' : formatDateBr(item.vencimento)}</td>
                  <td className="num">{formatMoney(item.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </Section>
  );
}

function Monthly({ mensal }: { mensal: any[] }) {
  const linhas = [...mensal].reverse();
  const maior = Math.max(1, ...mensal.map((mes) => Math.abs(mes.lucro)));
  return (
    <Section
      id="mensal"
      title="Resumo mensal"
      hint="Últimos 12 meses. Perdidos: venceram no mês e seguem sem renovar há mais de 7 dias."
    >
      <div className="rel-chart" role="img" aria-label="Lucro por mês nos últimos 12 meses">
        {mensal.map((mes) => (
          <div className="rel-chart-col" key={mes.mes} title={`${mes.rotulo}: ${formatMoney(mes.lucro)}`}>
            <span className="rel-chart-bar" style={{ height: `${(Math.max(0, mes.lucro) / maior) * 100}%` }} />
            <small>{mes.rotulo.slice(0, 3)}</small>
          </div>
        ))}
      </div>
      <div className="rel-table-wrap">
        <table className="rel-table">
          <thead>
            <tr>
              <th>Mês</th>
              <th className="num">Vendas</th>
              <th className="num">Receita</th>
              <th className="num">Custo</th>
              <th className="num">Lucro</th>
              <th className="num">Margem</th>
              <th className="num">Ticket médio</th>
              <th className="num">Novos</th>
              <th className="num">Perdidos</th>
              <th>
                <span className="sr-only">Planilha</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((mes) => (
              <tr key={mes.mes}>
                <td>{mes.rotulo}</td>
                <td className="num">{mes.vendas}</td>
                <td className="num">{formatMoney(mes.receita)}</td>
                <td className="num">{formatMoney(mes.custo)}</td>
                <td className={`num ${mes.lucro < 0 ? 'is-red' : 'is-green'}`}>{formatMoney(mes.lucro)}</td>
                <td className="num">{percent(mes.margem)}</td>
                <td className="num">{formatMoney(mes.ticketMedio)}</td>
                <td className="num">{mes.clientesNovos}</td>
                <td className="num">{mes.clientesPerdidos}</td>
                <td>
                  {mes.vendas > 0 && (
                    <a
                      className="rel-icon-link"
                      href={`/relatorios/transacoes.csv?mes=${mes.mes}`}
                      download
                      data-no-pjax=""
                      title={`Baixar as vendas de ${mes.rotulo} em planilha`}
                    >
                      <Icon name="download" />
                      <span className="sr-only">Planilha de {mes.rotulo}</span>
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Servers({ servidores }: { servidores: any }) {
  const total = servidores.linhas.reduce(
    (soma, linha) => ({ receita: soma.receita + linha.receita, custo: soma.custo + linha.custo, lucro: soma.lucro + linha.lucro }),
    { receita: 0, custo: 0, lucro: 0 },
  );
  return (
    <Section
      id="servidores"
      title="Lucro por servidor"
      hint="Vendas registradas no mês escolhido."
      actions={
        <form className="rel-inline-form" method="get" action="/relatorios#servidores">
          <label>
            <span className="sr-only">Mês</span>
            <select className="input" name="mes" defaultValue={servidores.mes}>
              {servidores.meses.map((mes) => (
                <option key={mes.mes} value={mes.mes}>
                  {mes.rotulo}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-muted" type="submit">
            Ver
          </button>
        </form>
      }
    >
      {servidores.linhas.length === 0 ? (
        <p className="muted">Nenhuma venda em {servidores.rotulo}.</p>
      ) : (
        <div className="rel-table-wrap">
          <table className="rel-table">
            <thead>
              <tr>
                <th>Servidor</th>
                <th className="num">Vendas</th>
                <th className="num">Receita</th>
                <th className="num">Custo</th>
                <th className="num">Lucro</th>
                <th className="num">Margem</th>
              </tr>
            </thead>
            <tbody>
              {servidores.linhas.map((linha) => (
                <tr key={linha.servidor}>
                  <td>{linha.servidor}</td>
                  <td className="num">{linha.vendas}</td>
                  <td className="num">{formatMoney(linha.receita)}</td>
                  <td className="num">{formatMoney(linha.custo)}</td>
                  <td className={`num ${linha.lucro < 0 ? 'is-red' : 'is-green'}`}>{formatMoney(linha.lucro)}</td>
                  <td className="num">{linha.receita > 0 ? percent(Math.round((linha.lucro / linha.receita) * 100)) : '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <th />
                <th className="num">{formatMoney(total.receita)}</th>
                <th className="num">{formatMoney(total.custo)}</th>
                <th className="num">{formatMoney(total.lucro)}</th>
                <th className="num">{total.receita > 0 ? percent(Math.round((total.lucro / total.receita) * 100)) : '—'}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Section>
  );
}

const pagamentoTexto = {
  pix: 'As mensagens levam o botão "Copiar código Pix" com o valor do plano.',
  link: 'As mensagens levam o link de renovação do cliente.',
  texto: 'Sem chave Pix em Configurações e sem banco integrado: as mensagens pedem para o cliente responder.',
};

function Recovery({ recuperacao, token }: { recuperacao: any; token?: string }) {
  const taxa = recuperacao.contatados ? Math.round((recuperacao.recuperados / recuperacao.contatados) * 100) : 0;
  return (
    <Section
      id="recuperacao"
      title="Recuperação de vencidos"
      hint="Clientes que venceram e não renovaram, e quantos voltaram depois de receber mensagem."
    >
      <div className="rel-stats">
        <Stat label="Vencidos sem renovar" value={String(recuperacao.vencidos.clientes)} note={`${formatMoney(recuperacao.vencidos.valor)} por mês em jogo`} tone="red" />
        <Stat label="Contatados (90 dias)" value={String(recuperacao.contatados)} note="Receberam mensagem de vencidos" />
        <Stat
          label="Recuperados (90 dias)"
          value={String(recuperacao.recuperados)}
          note={recuperacao.contatados ? `${percent(taxa)} · ${formatMoney(recuperacao.receita)}` : 'Pagaram em até 30 dias'}
          tone="green"
        />
      </div>
      <ul className="rel-chips">
        {recuperacao.faixas.map((faixa) => (
          <li key={faixa.rotulo}>
            <strong>{faixa.clientes}</strong> vencidos há {faixa.rotulo} · {formatMoney(faixa.valor)}
          </li>
        ))}
      </ul>
      {recuperacao.regras.length > 0 && (
        <div className="rel-rules">
          <h3>Regras de vencidos em Automação</h3>
          <ul>
            {recuperacao.regras.map((regra) => (
              <li key={regra.id}>
                <span className={`badge ${regra.ativa ? 'badge-green' : 'badge-gray'}`}>{regra.ativa ? 'Ativa' : 'Pausada'}</span>
                {regra.titulo} <span className="muted">· {regra.periodo} dia(s) após vencer</span>
              </li>
            ))}
          </ul>
          <Link className="btn btn-muted" href="/automacao" prefetch={false}>
            <Icon name="bolt" />
            <span>Abrir Automação</span>
          </Link>
        </div>
      )}
      {!recuperacao.sequenciaCompleta && (
        <form className="rel-card-form" method="post" action="/relatorios">
          <CsrfInput token={token} />
          <input type="hidden" name="action" value="recuperacao" />
          <div>
            <strong>Criar sequência de recuperação</strong>
            <p className="muted">
              Três mensagens: aos 7, 15 e 30 dias depois do vencimento. {pagamentoTexto[recuperacao.pagamento]} As regras
              são criadas pausadas: revise os textos em Mensagens e ative em Automação.
            </p>
          </div>
          {recuperacao.linkDisponivel && recuperacao.cupons.length > 0 && (
            <label>
              <span>Cupom na mensagem de 15 dias (opcional)</span>
              <select className="input" name="cupom_id" defaultValue="">
                <option value="">Sem cupom</option>
                {recuperacao.cupons.map((cupom) => (
                  <option key={cupom.id} value={cupom.id}>
                    {cupom.codigo} · {cupom.descricao}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="btn btn-primary" type="submit">
            <Icon name="plus" />
            <span>Criar sequência</span>
          </button>
        </form>
      )}
    </Section>
  );
}

function Trials({ testes }: { testes: any }) {
  return (
    <Section id="testes" title="Conversão de testes" hint="Testes dos últimos 6 meses e quantos viraram clientes pagantes.">
      <div className="rel-stats">
        <Stat label="Testes" value={String(testes.total)} note={`${testes.emAndamento} em andamento agora`} />
        <Stat label="Viraram clientes" value={String(testes.convertidos)} tone="green" />
        <Stat label="Conversão" value={percent(testes.taxa)} tone="blue" />
      </div>
      {!testes.lembreteAtivo && (
        <p className="rel-tip">
          <Icon name="warning" />
          <span>
            Nenhuma regra "Fim do teste" ativa. Um lembrete com o botão Pix antes do teste acabar costuma aumentar a conversão.{' '}
            <Link href="/automacao" prefetch={false}>
              Criar em Automação
            </Link>
          </span>
        </p>
      )}
      {testes.total > 0 ? (
        <div className="rel-table-wrap">
          <table className="rel-table">
            <thead>
              <tr>
                <th>Mês</th>
                <th className="num">Testes</th>
                <th className="num">Viraram clientes</th>
                <th className="num">Conversão</th>
              </tr>
            </thead>
            <tbody>
              {[...testes.meses].reverse().map((mes) => (
                <tr key={mes.mes}>
                  <td>{mes.rotulo}</td>
                  <td className="num">{mes.testes}</td>
                  <td className="num">{mes.convertidos}</td>
                  <td className="num">{mes.testes ? percent(mes.taxa) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Nenhum teste nos últimos 6 meses. Os testes criados em "Teste" aparecem aqui.</p>
      )}
    </Section>
  );
}

function Referrals({ indicacoes, token }: { indicacoes: any; token?: string }) {
  return (
    <Section
      id="indicacoes"
      title="Indicações"
      hint='Marque "Indicado por" no cadastro do cliente. Quando o indicado paga pela primeira vez, quem indicou ganha dias no vencimento.'
    >
      <form className="rel-card-form is-row" method="post" action="/relatorios">
        <CsrfInput token={token} />
        <input type="hidden" name="action" value="indicacao" />
        <label>
          <span>Dias de bônus para quem indicar (0 desliga)</span>
          <input
            className="input"
            name="dias"
            type="number"
            min={0}
            max={indicacoes.maxDias}
            step={1}
            inputMode="numeric"
            defaultValue={indicacoes.dias}
          />
        </label>
        <button className="btn btn-primary" type="submit">
          <Icon name="check" />
          <span>Salvar</span>
        </button>
      </form>
      <p className="muted rel-note">
        O bônus muda o vencimento aqui no gestor e gera uma notificação. Estenda também o acesso no painel do servidor.
      </p>
      {indicacoes.ranking.length > 0 ? (
        <div className="rel-table-wrap">
          <table className="rel-table">
            <thead>
              <tr>
                <th>Quem indicou</th>
                <th className="num">Indicados</th>
                <th className="num">Já pagaram</th>
                <th className="num">Dias ganhos</th>
              </tr>
            </thead>
            <tbody>
              {indicacoes.ranking.map((linha) => (
                <tr key={linha.id}>
                  <td>{linha.nome}</td>
                  <td className="num">{linha.indicados}</td>
                  <td className="num">{linha.pagantes}</td>
                  <td className="num">{linha.dias}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Nenhum cliente com "Indicado por" preenchido ainda.</p>
      )}
      {indicacoes.recompensas.length > 0 && (
        <details className="rel-details">
          <summary>Últimos bônus dados</summary>
          <ul className="rel-list">
            {indicacoes.recompensas.map((item, index) => (
              <li key={index}>
                <strong>{item.indicador}</strong> ganhou {item.dias} dias por indicar {item.indicado}
                {item.vencimentoNovo && <span className="muted"> · novo vencimento {formatDateBr(item.vencimentoNovo)}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}

export function ReportsScreen({ data }: { data?: any }) {
  const relatorio = data.relatorio;
  const token = data.page?.csrfToken;
  const mesAtual = relatorio?.mensal?.at(-1);
  return (
    <NativePanel data={data} path="/relatorios">
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/native-reports.css')} precedence="panel" />
      <div className="container page-relatorios" data-react-page="relatorios">
        {!relatorio ? (
          <p className="muted">Não foi possível carregar os relatórios. Recarregue a página.</p>
        ) : (
          <>
            <nav className="rel-nav" aria-label="Seções do relatório">
              {[
                ['previsao', 'Previsão'],
                ['mensal', 'Mensal'],
                ['servidores', 'Servidores'],
                ['recuperacao', 'Recuperação'],
                ['testes', 'Testes'],
                ['indicacoes', 'Indicações'],
              ].map(([id, label]) => (
                <a key={id} href={`#${id}`} data-no-pjax="">
                  {label}
                </a>
              ))}
            </nav>
            <div className="rel-stats rel-top">
              <Stat label="Lucro neste mês" value={formatMoney(mesAtual?.lucro || 0)} note={`${mesAtual?.vendas || 0} venda(s)`} tone="green" />
              <Stat label="Previsto (30 dias)" value={formatMoney(relatorio.previsao.total)} tone="blue" />
              <Stat label="Vencidos sem renovar" value={String(relatorio.recuperacao.vencidos.clientes)} tone="red" />
              <Stat label="Conversão de testes" value={percent(relatorio.testes.taxa)} />
            </div>
            <Forecast previsao={relatorio.previsao} />
            <Monthly mensal={relatorio.mensal} />
            <Servers servidores={relatorio.servidores} />
            <Recovery recuperacao={relatorio.recuperacao} token={token} />
            <Trials testes={relatorio.testes} />
            <Referrals indicacoes={relatorio.indicacoes} token={token} />
          </>
        )}
      </div>
    </NativePanel>
  );
}
