'use client';
import { useEffect, useRef, useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { PanelStyles } from '../../components/layout/PanelStyles.tsx';
import { PanelShell } from '../../components/layout/PanelShell.tsx';
import { PanelFlashNotice } from '../../components/ui/PanelNotice.tsx';
import { PanelControllers } from '../../components/layout/PanelControllers.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { PanelSearch } from '../../components/ui/PanelSearch.tsx';

const configs = {
  planos: {
    singular: 'plano',
    label: 'Plano',
    icon: 'package',
    card: 'plano-card',
    grid: 'plano-grid',
  },
  servidores: {
    singular: 'servidor',
    label: 'Servidor',
    icon: 'server',
    card: 'srv-card',
    grid: 'srv-grid',
  },
  aplicativos: {
    singular: 'aplicativo',
    label: 'Aplicativo',
    icon: 'phone',
    card: 'disp-card app-card',
    grid: 'disp-grid',
  },
  dispositivos: {
    singular: 'dispositivo',
    label: 'Dispositivo',
    icon: 'monitor',
    card: 'disp-card device-card',
    grid: 'disp-grid',
  },
};
const number = (value) =>
  Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const money = (value) =>
  Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const active = (item) =>
  item.ativo == null ? item.status !== 'Inativo' : Boolean(Number(item.ativo));

// Tom de cor fixo para cada nome: o mesmo app sempre tem a mesma cor.
function nameHue(name: unknown) {
  let hash = 0;
  for (const char of String(name ?? ''))
    hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

// Planos chamam a contagem de "clientes"; apps e aparelhos, de "clientesTotal".
const clientCount = (item: any) =>
  Number(item.clientesTotal ?? item.clientes) || 0;
const compactCatalog = (catalog: unknown) =>
  catalog === 'aplicativos' ||
  catalog === 'dispositivos' ||
  catalog === 'planos' ||
  catalog === 'servidores';

function DeleteForm({
  catalog,
  item,
  token,
}: {
  catalog?: any;
  item?: any;
  token?: string;
}) {
  const submit = useNativeSubmit(`Deseja apagar ${item.nome}?`);
  return (
    <form
      className={`action-form ${catalog === 'servidores' ? 'srv-act-form' : catalog === 'planos' ? 'plano-del-form' : 'disp-del-form'}`}
      method="post"
      action={`/${catalog}`}
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <input
        type="hidden"
        name="action"
        value={`delete_${configs[catalog].singular}`}
      />
      <input type="hidden" name="id" value={item.id} />
      <button
        type="submit"
        className={
          catalog === 'servidores' ? 'srv-act danger' : 'cli-ico-btn danger'
        }
        aria-label={`Apagar ${item.nome}`}
        title={`Excluir ${item.nome}`}
      >
        <Icon name="trash" />
        {compactCatalog(catalog) ? null : 'Excluir'}
      </button>
    </form>
  );
}

function CatalogEditor({
  catalog,
  item,
  token,
  onClose,
}: {
  catalog?: any;
  item?: any;
  token?: string;
  onClose?: (...args: any[]) => any;
}) {
  const config = configs[catalog];
  const compact = [
    'planos',
    'servidores',
    'aplicativos',
    'dispositivos',
  ].includes(catalog);
  const dialog = useRef(null);
  const submit = useNativeSubmit();
  const [tipo, setTipo] = useState(item?.tipo || 'Dias');
  const [periodo, setPeriodo] = useState(item?.periodo ?? 30);
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement as HTMLElement;
    element.showModal();
    document.body.classList.add('modal-open');
    return () => {
      element.close();
      document.body.classList.remove('modal-open');
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  useEffect(() => {
    const element = dialog.current;
    element.addEventListener('gestor:submit-success', onClose);
    return () => element.removeEventListener('gestor:submit-success', onClose);
  }, [onClose]);
  function field(label, name, value, props: Record<string, any> = {}) {
    return (
      <label className={`field ${compact && name === 'nome' ? 'full' : ''}`}>
        <span>{label}</span>
        <input
          className="input"
          name={name}
          defaultValue={value ?? ''}
          {...props}
        />
      </label>
    );
  }
  const statusField = (
    <label className={`field ${catalog === 'aplicativos' ? '' : 'full'}`}>
      <span>Status</span>
      <select
        className="input"
        name="status"
        defaultValue={item?.status || 'Ativo'}
      >
        <option>Ativo</option>
        <option>Inativo</option>
      </select>
    </label>
  );
  return (
    <dialog
      ref={dialog}
      className={`modal react-catalog-dialog ${compact ? 'catalog-editor' : ''} ${catalog === 'planos' ? 'plan-editor' : catalog === 'servidores' ? 'server-editor' : catalog === 'aplicativos' ? 'app-editor' : catalog === 'dispositivos' ? 'device-editor' : ''}`}
      style={
        { '--dialog-width': `${compact ? 520 : 600}px` } as React.CSSProperties
      }
      aria-labelledby="catalog-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-header">
        <h3 id="catalog-editor-title">
          {`${item ? 'Editar' : 'Novo'} ${compact ? config.singular : config.label}`}
        </h3>
      </div>
      <form
        method="post"
        action={`/${catalog}`}
        id="react-catalog-form"
        className="modal-body"
        data-native-submit="1"
        onSubmit={submit}
      >
        <CsrfInput token={token} />
        <input
          type="hidden"
          name="action"
          value={`${item ? 'update' : 'create'}_${config.singular}`}
        />
        <input type="hidden" name="id" value={item?.id ?? ''} />
        <div className="form-grid">
          {field(
            compact
              ? `Nome do ${config.singular} *`
              : `Nome do ${config.label} *`,
            'nome',
            item?.nome,
            {
              required: true,
              ...(catalog === 'planos'
                ? {
                    maxLength: 120,
                    pattern: '.*\\S.*',
                    placeholder: 'Ex.: Mensal',
                  }
                : {}),
            },
          )}
          {catalog === 'planos' && (
            <>
              <input
                type="hidden"
                name="observacao"
                value={item?.observacao ?? ''}
              />
              <label className="field">
                <span>Duração *</span>
                <span className="input-combo">
                  <input
                    className="input"
                    type="number"
                    name="periodo"
                    min="1"
                    max="2147483647"
                    step="1"
                    inputMode="numeric"
                    required
                    value={periodo}
                    onChange={(event) =>
                      setPeriodo((event.target as HTMLInputElement).value)
                    }
                  />
                  <select
                    className="input"
                    name="tipo"
                    aria-label="Unidade"
                    value={tipo}
                    onChange={(event) =>
                      setTipo((event.target as HTMLSelectElement).value)
                    }
                  >
                    <option value="Dias">
                      {Number(periodo) === 1 ? 'dia' : 'dias'}
                    </option>
                    <option value="Meses">
                      {Number(periodo) === 1 ? 'mês' : 'meses'}
                    </option>
                  </select>
                </span>
              </label>
              <label className="field">
                <span>Créditos por renovação *</span>
                <span className="input-affix">
                  <input
                    className="input"
                    type="number"
                    name="creditos"
                    min="0"
                    max="2147483647"
                    step="1"
                    inputMode="numeric"
                    required
                    defaultValue={Math.trunc(Number(item?.creditos ?? 1))}
                  />
                  <small>créditos</small>
                </span>
              </label>
              <label className="switch-field full">
                <span>Ativado</span>
                <input
                  type="checkbox"
                  className="switch"
                  name="ativo"
                  value="1"
                  defaultChecked={!item || active(item)}
                />
              </label>
            </>
          )}
          {catalog === 'servidores' && (
            <>
              <input
                type="hidden"
                name="identificador"
                value={item?.identificador || ''}
              />
              <input type="hidden" name="sessao" value="Não definido" />
              <ServerCredits item={item} />
            </>
          )}
          {catalog === 'aplicativos' &&
            field(
              'Renovação (R$)',
              'valor_renovacao',
              item?.valorRenovacao ?? 0,
              { type: 'number', step: '0.01', min: 0 },
            )}
          {catalog === 'aplicativos' && statusField}
          {catalog !== 'planos' && (
            <label className="field full">
              <span>
                {catalog === 'servidores' ? 'Observações' : 'Descrição'}
              </span>
              <textarea
                className="input"
                rows={compact ? 2 : 3}
                placeholder={
                  catalog === 'servidores'
                    ? 'Ex.: painel, contato do revendedor…'
                    : undefined
                }
                name={
                  catalog === 'planos'
                    ? 'observacao'
                    : catalog === 'servidores'
                      ? 'observacao_servidor'
                      : 'descricao'
                }
                defaultValue={
                  item?.observacao ??
                  item?.observacaoServidor ??
                  item?.descricao ??
                  ''
                }
              />
            </label>
          )}
          {catalog === 'dispositivos' && statusField}
        </div>
      </form>
      <div className="modal-footer">
        <button className="btn btn-muted" type="button" onClick={onClose}>
          Cancelar
        </button>
        <button
          className="btn btn-primary"
          type="submit"
          form="react-catalog-form"
        >
          {item ? 'Salvar' : 'Cadastrar'}
        </button>
      </div>
    </dialog>
  );
}

// Saldo e custo com unidade dentro do campo e o total em reais logo abaixo.
function ServerCredits({ item }: { item?: any }) {
  const [credits, setCredits] = useState(
    String(Math.trunc(Number(item?.creditos ?? 0))),
  );
  const [cost, setCost] = useState(Number(item?.valorCred ?? 2).toFixed(2));
  const total = Math.max(0, Number(credits) || 0) * (Number(cost) || 0);
  const low = (Number(credits) || 0) <= 3;
  return (
    <>
      <label className="field">
        <span>Saldo de créditos</span>
        <span className="input-affix">
          <input
            className="input"
            name="creditos"
            type="number"
            step="1"
            min="0"
            inputMode="numeric"
            value={credits}
            onChange={(event) =>
              setCredits((event.target as HTMLInputElement).value)
            }
          />
          <small>créditos</small>
        </span>
      </label>
      <label className="field">
        <span>Custo por crédito</span>
        <span className="input-affix has-prefix">
          <small>R$</small>
          <input
            className="input"
            name="valor_cred"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            value={cost}
            onChange={(event) =>
              setCost((event.target as HTMLInputElement).value)
            }
          />
        </span>
      </label>
      <p className={`server-credit-total full${low ? ' is-low' : ''}`}>
        <span>Saldo em reais</span>
        <strong>{money(total).replace(/\s/g, '')}</strong>
        {low && <em>Saldo baixo</em>}
      </p>
    </>
  );
}

export function CatalogScreen({ data }: { data?: any }) {
  const { catalog, items } = data;
  const config = configs[catalog];
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState(null);
  // O item mais usado enche a barra; os outros ficam proporcionais a ele.
  const maxClients = Math.max(0, ...items.map((item) => clientCount(item)));
  const filtered = items.filter((item) =>
    normalize(
      [
        item.nome,
        item.descricao,
        item.observacao,
        item.observacaoServidor,
        item.identificador,
        active(item) ? 'Ativo' : 'Inativo',
      ]
        .filter(Boolean)
        .join(' '),
    ).includes(normalize(search.trim())),
  );
  return (
    <>
      <PanelStyles />
      <meta name="csrf-token" content={data.page.csrfToken} />
      <PanelShell data={{ ...data, currentPath: `/${catalog}` }}>
        <PanelFlashNotice success={data.success} error={data.error} />
        <div
          className={`container page-${catalog} ui-catalog`}
          data-react-page={catalog}
        >
          <div className="ui-toolbar">
            <PanelSearch
              placeholder={`Buscar ${config.singular}...`}
              label={`Buscar ${config.singular}`}
              value={search}
              onChange={setSearch}
            />
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setEditor({ item: null })}
            >
              <Icon name="plus" /> Novo {config.singular}
            </button>
          </div>
          <p
            className="panel-search-results"
            role="status"
            aria-live="polite"
            hidden={!search.trim()}
          >
            {search.trim() && `${filtered.length} resultado(s)`}
          </p>
          {!filtered.length && (
            <div className="cli-empty">
              <h3>
                {items.length
                  ? 'Nenhum resultado encontrado'
                  : `Nenhum ${config.singular} cadastrado`}
              </h3>
              <p className="muted">
                {items.length
                  ? 'Tente outro nome ou status.'
                  : 'Use o botão acima para cadastrar.'}
              </p>
            </div>
          )}
          <div className={`catalog-grid ${config.grid}`}>
            {filtered.map((item) => {
              const clients = clientCount(item);
              const share = maxClients ? clients / maxClients : 0;
              return (
                <article
                  className={`catalog-card ${config.card} ${catalog === 'servidores' ? (Number(item.creditos) <= 0 ? 'srv-no-balance' : '') : !active(item) ? (catalog === 'planos' ? 'plano-inativo' : catalog === 'aplicativos' ? 'app-inativo' : 'device-inativo') : ''}`}
                  key={item.id}
                  data-catalog-item={item.id}
                  data-credit-balance={
                    catalog === 'servidores'
                      ? Number(item.creditos) <= 0
                        ? 'empty'
                        : Number(item.creditos) <= 3
                          ? 'low'
                          : 'available'
                      : undefined
                  }
                >
                  <div
                    className={`catalog-card-head ${
                      catalog === 'planos'
                        ? 'plano-head'
                        : catalog === 'servidores'
                          ? 'srv-head'
                          : 'disp-card-top'
                    }`}
                  >
                    {compactCatalog(catalog) ? (
                      <span
                        className="catalog-card-icon catalog-card-initial"
                        style={{ '--item-hue': nameHue(item.nome) } as any}
                        aria-hidden="true"
                      >
                        {String(item.nome || '?')
                          .trim()
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                    ) : (
                      <span className="catalog-card-icon">
                        <Icon name={config.icon} />
                      </span>
                    )}
                    <div className="catalog-card-title">
                      <strong>{item.nome}</strong>
                      {catalog === 'servidores' && item.identificador && (
                        <small>{item.identificador}</small>
                      )}
                    </div>
                    <span
                      className={`catalog-card-status ${
                        catalog === 'servidores'
                          ? 'srv-balance-badge'
                          : `badge ${active(item) ? 'badge-green' : 'badge-muted'}`
                      }`}
                    >
                      {catalog === 'servidores'
                        ? Number(item.creditos) > 0
                          ? Number(item.creditos) <= 3
                            ? 'Saldo baixo'
                            : 'Com saldo'
                          : 'Sem saldo'
                        : active(item)
                          ? 'Ativo'
                          : 'Inativo'}
                    </span>
                  </div>
                  {compactCatalog(catalog) && (
                    <div className="catalog-usage">
                      <div className="catalog-usage-count">
                        <strong>{number(clients)}</strong>
                        <span>{clients === 1 ? 'cliente' : 'clientes'}</span>
                        {clients > 0 && clients === maxClients && (
                          <em className="catalog-usage-top">Mais usado</em>
                        )}
                      </div>
                      <div
                        className="catalog-usage-bar"
                        role="presentation"
                        title={`${clients} de ${maxClients} (o mais usado)`}
                      >
                        <i style={{ width: `${Math.round(share * 100)}%` }} />
                      </div>
                      {catalog === 'planos' && (
                        <div className="catalog-usage-details">
                          <span>
                            <small>Duração</small>
                            <strong>
                              {item.periodo}{' '}
                              {String(item.tipo).toLowerCase() === 'meses'
                                ? Number(item.periodo) === 1
                                  ? 'mês'
                                  : 'meses'
                                : Number(item.periodo) === 1
                                  ? 'dia'
                                  : 'dias'}
                            </strong>
                          </span>
                          <span title="Créditos usados por renovação">
                            <small>Créditos por renovação</small>
                            <strong>{number(item.creditos)}</strong>
                          </span>
                        </div>
                      )}
                      {catalog === 'servidores' && (
                        <div className="catalog-usage-details srv-details">
                          <span>
                            <small>Créditos</small>
                            <strong className="srv-cred">
                              {number(item.creditos)}
                            </strong>
                          </span>
                          <span>
                            <small>Custo por crédito</small>
                            <strong>{money(item.valorCred)}</strong>
                          </span>
                          <span title="Créditos × custo por crédito">
                            <small>Saldo em reais</small>
                            <strong>
                              {money(
                                Math.max(0, Number(item.creditos) || 0) *
                                  (Number(item.valorCred) || 0),
                              )}
                            </strong>
                          </span>
                        </div>
                      )}
                      {catalog === 'aplicativos' && (
                        <div
                          className="catalog-usage-price"
                          data-defined={Number(item.valorRenovacao) > 0}
                        >
                          <span>Valor de renovação</span>
                          <strong>
                            {Number(item.valorRenovacao) > 0
                              ? money(item.valorRenovacao)
                              : 'Não definido'}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                  {(item.descricao ||
                    item.observacao ||
                    item.observacaoServidor) && (
                    <p
                      className={`catalog-card-description ${
                        catalog === 'planos'
                          ? 'plano-desc'
                          : catalog === 'servidores'
                            ? 'srv-note'
                            : catalog === 'aplicativos'
                              ? 'app-desc'
                              : 'device-desc'
                      }`}
                    >
                      {item.descricao ||
                        item.observacao ||
                        item.observacaoServidor}
                    </p>
                  )}
                  <div
                    className={`catalog-card-actions ${
                      catalog === 'planos'
                        ? 'plano-actions'
                        : catalog === 'servidores'
                          ? 'srv-actions'
                          : 'disp-actions'
                    }`}
                  >
                    <button
                      type="button"
                      className={
                        catalog === 'servidores'
                          ? 'srv-act'
                          : catalog === 'planos'
                            ? 'btn btn-muted plano-edit'
                            : 'btn btn-muted disp-edit'
                      }
                      aria-label={`Editar ${item.nome}`}
                      onClick={() => setEditor({ item })}
                    >
                      <Icon name="edit" /> Editar
                    </button>
                    <DeleteForm
                      catalog={catalog}
                      item={item}
                      token={data.page.csrfToken}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
        {editor && (
          <CatalogEditor
            catalog={catalog}
            {...editor}
            token={data.page.csrfToken}
            onClose={() => setEditor(null)}
          />
        )}
      </PanelShell>
      <PanelControllers revision={data} />
    </>
  );
}
