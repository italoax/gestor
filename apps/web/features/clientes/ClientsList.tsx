import { ClientRow } from './ClientRow.tsx';
import { Fragment } from 'react';
import Link from 'next/link';
import { Icon } from '../../components/ui/primitives.tsx';
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { formatMoney } from '../../../../shared/format.ts';
import { sortClients } from '../../../../shared/clients/model.ts';
import { PanelSearch } from '../../components/ui/PanelSearch.tsx';
import { matchesClientFilters, clientFilterToday } from '../../../../shared/clients/filters.ts';
import { useClientFilters } from './useClientFilters.ts';
import { ClientFiltersBar } from './ClientFilters.tsx';
import { ClientBulkActions } from './ClientBulkActions.tsx';
import { writeClientFilters } from '../../../../shared/clients/filters.ts';
import { clientListQuery } from '../../../../shared/clientListQuery.ts';

export function ClientsList({
  clientes,
  planos,
  servidores,
  mensagens,
  renovacoesPendentes,
  csrfToken,
  now,
  verArquivados,
  verTestes,
  filterQuery,
  savedFiltersKey,
  paginacao,
  onQueryChange,
}: {
  clientes?: any;
  planos?: any;
  servidores?: any;
  mensagens?: any;
  renovacoesPendentes?: any;
  csrfToken?: any;
  now?: Date;
  verArquivados?: any;
  verTestes?: boolean;
  filterQuery?: string;
  savedFiltersKey?: string;
  paginacao?: any;
  onQueryChange?: (href: string) => void;
}) {
  const sortNow = useMemo(() => new Date(now), [now]);
  const selectedClientId = clientListQuery(filterQuery || '').clientId;
  const today = useMemo(() => clientFilterToday(sortNow), [sortNow]);
  const filterControl = useClientFilters(
    filterQuery,
    savedFiltersKey,
    onQueryChange ||
      (paginacao ? (href) => window.location.assign(href) : undefined),
  );
  const [localSort, setSort] = useState({
    column: 'status',
    direction: 'desc',
  });
  const sort = paginacao
    ? { column: paginacao.ordenar, direction: paginacao.direcao }
    : localSort;
  const [selected, setSelected] = useState(new Map<any, any>());
  const selectAllCheckbox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const current = new Map(clientes.map((client) => [client.id, client]));
    setSelected(
      (previous) =>
        new Map(
          [...previous].flatMap(([id, client]) =>
            current.has(id)
              ? [[id, current.get(id)]]
              : paginacao
                ? [[id, client]]
                : [],
          ),
        ),
    );
  }, [clientes, paginacao]);
  useEffect(() => setSelected(new Map()), [verArquivados, verTestes]);
  const clientesOrdenados = useMemo(
    () => (paginacao ? clientes : sortClients(clientes, sort, sortNow)),
    [clientes, paginacao, sort.column, sort.direction, sortNow],
  );
  const visible = useMemo(
    () =>
      paginacao
        ? clientesOrdenados
        : clientesOrdenados.filter((client) =>
            matchesClientFilters(client, filterControl.filters, today),
          ),
    [clientesOrdenados, paginacao, filterControl.filters, today],
  );
  const visibleIds = new Set(visible.map((client) => client.id));
  const selectedClients = [...selected.values()];
  const total = paginacao?.total ?? clientes.length;
  const selectedVisibleCount = visible.filter((client) =>
    selected.has(client.id),
  ).length;
  useEffect(() => {
    if (selectAllCheckbox.current)
      selectAllCheckbox.current.indeterminate =
        selectedVisibleCount > 0 && selectedVisibleCount < visible.length;
  }, [selectedVisibleCount, visible.length]);
  const selectRow = useCallback(
    (id, checked) =>
      setSelected((prev) => {
        const next = new Map(prev);
        checked
          ? next.set(
              id,
              clientes.find((client) => client.id === id),
            )
          : next.delete(id);
        return next;
      }),
    [clientes],
  );
  const selectAll = (checked) =>
    setSelected((prev) => {
      const next = new Map(prev);
      visible.forEach((c) => (checked ? next.set(c.id, c) : next.delete(c.id)));
      return next;
    });
  const toggleSort = (column) => {
    if (paginacao) {
      const url = new URL(window.location.href);
      url.search = writeClientFilters(filterControl.filters, url.search);
      url.searchParams.delete('pagina');
      url.searchParams.set('ordenar', column);
      url.searchParams.set(
        'direcao',
        sort.column === column && sort.direction === 'asc' ? 'desc' : 'asc',
      );
      if (onQueryChange) onQueryChange(url.pathname + url.search);
      else window.location.assign(url.pathname + url.search);
      return;
    }
    setSort((prev) => ({
      column,
      direction:
        prev.column !== column || !prev.direction
          ? 'asc'
          : prev.direction === 'asc'
            ? 'desc'
            : '',
    }));
  };
  return (
    <div className="container page-clientes" data-search-scope="">
      {verTestes && <section className="card trial-clients-intro">
        <div>
          <h2>Teste</h2>
          <p className="muted">Cadastre a data e o horário de término. Em Automação, crie uma regra com o gatilho “Teste acabando” para escolher a mensagem e quantos minutos antes enviar o lembrete. O cadastro não registra pagamento nem baixa créditos.</p>
        </div>
        <a className="btn btn-muted" href="/automacao">Configurar lembrete</a>
      </section>}
      {renovacoesPendentes && renovacoesPendentes.length ? (
        <>
          <section
            className="card renewal-pending"
            id="renovacoes-pendentes"
            aria-labelledby="renewal-pending-title"
          >
            <h2 id="renewal-pending-title">
              Pagamentos recebidos — renovar no painel
            </h2>
            <p className="muted">
              Renove o acesso no outro painel e confirme aqui para atualizar o
              controle.
            </p>
            {renovacoesPendentes.map((p, index) => {
              return (
                <Fragment key={p?.id ?? index}>
                  <div className="renewal-pending-row">
                    <div>
                      <strong>{p.nome}</strong>
                      <p>
                        {formatMoney(p.valor)}
                        {' · '}
                        {p.duracao}
                        {' · '}
                        {p.plano}
                      </p>
                    </div>
                    <button
                      className="btn btn-primary"
                      type="button"
                      data-confirm-renovacao={p.id}
                    >
                      Marcar como renovado
                    </button>
                  </div>
                </Fragment>
              );
            })}
          </section>
        </>
      ) : null}
      {selectedClientId && <div className="client-selection-notice" role="status">
        <p>{clientes.length ? `Exibindo o cadastro #${selectedClientId} selecionado no dashboard.` : `O cadastro #${selectedClientId} não foi encontrado nesta lista.`}</p>
        <Link href={verTestes ? '/clientes-em-teste' : verArquivados ? '/clientes?arquivados=1' : '/clientes'} prefetch={false}>Ver todos os clientes</Link>
      </div>}
      <div className="ui-toolbar">
        <div className="cliente-search">
          <PanelSearch
            id="cliente-search-input"
            placeholder="Buscar clientes..."
            label="Buscar clientes"
            value={filterControl.filters.busca}
            onChange={(value) => filterControl.change('busca', value)}
            legacySearch={!paginacao}
          />
          <div
            className="cliente-search-results"
            data-search-results=""
            role="status"
            aria-live="polite"
            aria-atomic="true"
            hidden={!filterControl.active}
          >
            {visible.length
              ? `${total} ${total === 1 ? 'cliente encontrado' : 'clientes encontrados'}.`
              : 'Nenhum cliente encontrado. Ajuste a busca ou os filtros.'}
          </div>
        </div>
        <button
          className="btn btn-primary cli-new-btn"
          type="button"
          data-open-modal={verTestes ? undefined : 'modal-add-cliente'}
          data-create-trial={verTestes ? '' : undefined}
        >
          <Icon name="plus" />
          {verTestes ? 'Novo teste' : 'Novo cliente'}
        </button>
      </div>
      {!verTestes && (
        <ClientFiltersBar
          control={filterControl}
          clientes={clientes}
          planos={planos}
          servidores={servidores}
        />
      )}
      {(clientes.length > 0 || selected.size > 0) && (
        <ClientBulkActions
          clients={selectedClients}
          visibleIds={visibleIds}
          totalVisible={visible.length}
          onSelectVisible={() => selectAll(true)}
          onClear={() => setSelected(new Map())}
          onKeepVisible={() =>
            setSelected(
              new Map(
                selectedClients
                  .filter((client) => visibleIds.has(client.id))
                  .map((client) => [client.id, client]),
              ),
            )
          }
          mensagens={mensagens}
          csrfToken={csrfToken}
          now={sortNow}
          archived={Boolean(verArquivados)}
        />
      )}
      {!clientes.length && !filterControl.active && !selectedClientId ? (
        <>
          <div className="cli-empty">
            <div className="cli-empty-ico">
              <Icon name="👥" />
            </div>
            <h3>{verTestes ? 'Nenhum cliente em teste' : 'Nenhum cliente cadastrado'}</h3>
            <p className="muted">
              {verTestes ? 'Adicione um teste e informe quando ele termina para programar o lembrete.' : 'Comece adicionando seu primeiro cliente.'}
            </p>
            <button
              className="btn btn-primary"
              type="button"
              data-open-modal={verTestes ? undefined : 'modal-add-cliente'}
              data-create-trial={verTestes ? '' : undefined}
            >
              <Icon name="users" />
              {verTestes ? 'Adicionar primeiro teste' : 'Adicionar Primeiro Cliente'}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="cli-table-card">
            <div className="table-wrapper">
              <table className="cli-table table-clientes">
                <thead>
                  <tr>
                    <th className="col-check">
                      <label className="client-select-all">
                        <input
                          ref={selectAllCheckbox}
                          type="checkbox"
                          className="cli-check"
                          aria-label="Selecionar todos os clientes visíveis"
                          checked={
                            visible.length > 0 &&
                            visible.every((c) => selected.has(c.id))
                          }
                          onChange={(event) =>
                            selectAll((event.target as HTMLInputElement).checked)
                          }
                        />
                      </label>
                    </th>
                    {Object.entries({
                      nome: 'Cliente',
                      whatsapp: 'WhatsApp',
                      plano: 'Plano',
                      valor: 'Valor',
                      servidor: 'Servidor',
                      aplicativo: 'Aplicativo',
                      vencimento: verTestes ? 'Término do teste' : 'Vencimento',
                      status: 'Status',
                    }).map(([column, label]) => (
                      <th
                        key={column}
                        data-sort-col={column}
                        aria-sort={
                          sort.column === column && sort.direction
                            ? sort.direction === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                        }
                      >
                        <button
                          type="button"
                          className="cli-react-sort"
                          onClick={() => toggleSort(column)}
                        >
                          {label}
                          {sort.column === column && sort.direction
                            ? sort.direction === 'asc'
                              ? ' ↑'
                              : ' ↓'
                            : ''}
                        </button>
                      </th>
                    ))}
                    <th className="col-acoes">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <ClientRow
                      key={c.id}
                      {...{
                        c,
                        planos,
                        servidores,
                        sortNow,
                        selected: selected.has(c.id),
                        visible: visibleIds.has(c.id),
                        selectRow,
                        csrfToken,
                        verArquivados,
                      }}
                    />
                  ))}
                  {!visible.length && (
                    <tr>
                      <td colSpan={10} className="client-filter-empty">
                        Nenhum cliente corresponde aos filtros.
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={filterControl.clear}
                        >
                          Limpar filtros
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="cli-table-foot">
              <span className="muted">
                {paginacao
                  ? `${total}`
                  : filterControl.active
                    ? `${visible.length} de ${clientes.length}`
                    : clientes.length}{' '}
                cliente{total === 1 ? '' : 's'}
              </span>
              {paginacao && (
                <nav
                  aria-label="Paginação de clientes"
                  className="client-pagination"
                >
                  {paginacao.anterior && (
                    <a
                      className="btn btn-muted"
                      href={paginacao.anterior}
                      rel="prev"
                    >
                      Anterior
                    </a>
                  )}
                  <span aria-live="polite">
                    Página {paginacao.pagina} de {paginacao.paginas}
                  </span>
                  {paginacao.proxima && (
                    <a
                      className="btn btn-muted"
                      href={paginacao.proxima}
                      rel="next"
                    >
                      Próxima
                    </a>
                  )}
                </nav>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
