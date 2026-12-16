import { Icon, CsrfInput, StatusBadge } from '../../components/ui/primitives.tsx';
import { memo } from 'react';
import {
  formatMoney,
  formatDateBr,
  formatDateInput,
  statusByVencimento,
  statusUrgency,
} from '../../../../shared/format.ts';

function ExpiryDate({
  date,
  hour,
  status,
  now,
}: {
  date: unknown;
  hour?: unknown;
  status: unknown;
  now: Date;
}) {
  const time = hour ? String(hour).slice(0, 5) : '';
  const expiryStatus = statusByVencimento(status, date, now, hour);
  return (
    <div className="cli-expiry-access">
      <span className="cli-expiry-date" data-expiry-tone={expiryStatus.color}>
        {formatDateBr(date)}
      </span>
      {time && (
        <small className="cli-expiry-time" title="Horário de vencimento">
          <Icon name="clock" />
          <time dateTime={time}>{`às ${time}`}</time>
        </small>
      )}
    </div>
  );
}

// Cliente com duas contas em que só uma venceu: a situação continua a da
// primeira conta, e este aviso mostra que a outra precisa de renovação.
function oneAccountOverdue(c: any, now: Date) {
  if (!c.adicional || c.status !== 'Ativo') return false;
  const overdue = [c.vencimento, c.adicional.vencimento].filter(
    (date) => statusByVencimento(c.status, date, now).type === 'vencido',
  ).length;
  return overdue === 1;
}

type ClientRowProps = {
  c?: any;
  planos?: any;
  servidores?: any;
  sortNow?: any;
  selected?: boolean;
  visible?: boolean;
  selectRow?: any;
  csrfToken?: any;
  verArquivados?: any;
};

export const ClientRow = memo(function ClientRow({
  c,
  planos,
  servidores,
  sortNow,
  selected,
  visible,
  selectRow,
  csrfToken,
  verArquivados,
}: ClientRowProps) {
  const cStatus = statusByVencimento(c.status, c.vencimento, sortNow, c.horaVencimento);
  return (
    <tr
      className={[!visible ? 'hidden' : '', selected ? 'is-selected' : '']
        .filter(Boolean)
        .join(' ')}
      data-search-item=""
      data-id={c.id}
      data-vencimento-status={cStatus.type}
      data-search-text={[
        c.nome,
        c.user,
        c.telefone,
        c.email,
        c.plano,
        c.adicional?.plano,
        c.adicional?.servidor,
        c.servidor,
        c.aplicativo,
        c.adicional?.aplicativo,
      ]
        .filter(Boolean)
        .join(' ')}
      data-sort-nome={c.nome || ''}
      data-sort-whatsapp={c.telefone || ''}
      data-sort-plano={c.plano || ''}
      data-sort-valor={Number(c.valor || 0) + Number(c.adicional?.valor || 0)}
      data-sort-servidor={c.servidor || ''}
      data-sort-aplicativo={c.aplicativo || ''}
      data-sort-vencimento={formatDateInput(c.vencimento)}
      data-sort-status={statusUrgency(c.status, c.vencimento, sortNow)}
    >
      <ClientRowContent
        {...{
          c,
          planos,
          servidores,
          sortNow,
          selected,
          selectRow,
          csrfToken,
          verArquivados,
        }}
      />
    </tr>
  );
});

// Filtering changes the row visibility without rebuilding its cells and actions.
const ClientRowContent = memo(function ClientRowContent({
  c,
  planos,
  servidores,
  sortNow,
  selected,
  selectRow,
  csrfToken,
  verArquivados,
}: ClientRowProps) {
  const cStatus = statusByVencimento(c.status, c.vencimento, sortNow, c.horaVencimento);
  const contaVencida = oneAccountOverdue(c, sortNow);
  const servidorAtual = servidores.find((s) => s.nome === c.servidor);
  const planoAtual = planos.find((p) => p.nome === c.plano);
  return (
    <>
      <td className="col-check">
        <label className="client-row-select">
          <input
            type="checkbox"
            className="cli-check"
            aria-label={`Selecionar ${c.nome}`}
            checked={selected}
            onChange={(event) =>
              selectRow(c.id, (event.target as HTMLInputElement).checked)
            }
          />
          <span className="client-row-select-label">Selecionar cliente</span>
        </label>
      </td>
      <td className="cli-c-nome">
        <strong>{c.nome}</strong>
        <span className="hidden-search">
          {c.user || ''}
          {c.email || ''}
          {c.telefone}
        </span>
        {c.user ? <small>{c.user}</small> : null}

        <div className="cli-m">
          <div className="cli-m-head">
            <div className="cli-m-name">
              <strong title={c.nome}>{c.nome}</strong>
              {c.user ? (
                <>
                  <small>{c.user}</small>
                </>
              ) : null}
            </div>
            <div className="cli-m-price">
              {formatMoney(
                Number(c.valor || 0) + Number(c.adicional?.valor || 0),
              )}
              {c.adicional && <small>2 acessos</small>}
            </div>
          </div>
          <div className="cli-m-meta">
            <span className={`cli-m-pill cli-m-status status-${cStatus.type}`}>
              {cStatus.label || cStatus.type}
            </span>
            {contaVencida && (
              <span className="cli-account-overdue">1 conta vencida</span>
            )}
            <span className="cli-m-dot">·</span>
            <span className="cli-m-venc">
              <Icon name="calendar" />
              <time dateTime={formatDateInput(c.vencimento)}>
                {formatDateBr(c.vencimento)}
                {c.status === 'Teste' && c.horaVencimento ? ` às ${String(c.horaVencimento).slice(0, 5)}` : ''}
              </time>
            </span>
          </div>
        </div>
      </td>
      <td>
        <span className="cli-wpp">{c.telefone}</span>
      </td>
      <td className="cli-access-cell">
        <div className="cli-access-line">{c.plano || '-'}</div>
        {c.adicional ? (
          <>
            <div className="cli-access-line">{c.adicional.plano || '-'}</div>
          </>
        ) : null}
      </td>
      <td className="cli-price-cell">
        <strong className="cli-price-total">
          {formatMoney(Number(c.valor || 0) + Number(c.adicional?.valor || 0))}
        </strong>
        {c.adicional ? (
          <>
            <small className="cli-price-label">Total dos 2 acessos</small>
            <small className="cli-price-part">1 ·{formatMoney(c.valor)}</small>
            <small className="cli-price-part">
              2 ·{formatMoney(c.adicional.valor)}
            </small>
          </>
        ) : null}
      </td>
      <td className="cli-access-cell">
        <div className="cli-access-line">
          {c.adicional ? (
            <>
              <span className="cli-access-number" title="Acesso principal">
                1
              </span>
            </>
          ) : null}
          <span>{c.servidor || '-'}</span>
        </div>
        {c.adicional ? (
          <>
            <div className="cli-access-line">
              <span className="cli-access-number" title="Acesso adicional">
                2
              </span>
              <span>{c.adicional.servidor || '-'}</span>
            </div>
          </>
        ) : null}
      </td>
      <td className="cli-app-cell cli-access-cell">
        <div className="cli-access-line">
          <span className="cli-app-name">
            <Icon name="phone" />
            {c.aplicativo || '-'}
          </span>
        </div>
        {c.adicional ? (
          <>
            <div className="cli-access-line">
              <span className="cli-app-name">
                <Icon name="phone" />
                {c.adicional.aplicativo || '-'}
              </span>
            </div>
          </>
        ) : null}
      </td>
      <td className="cli-venc">
        <ExpiryDate
          date={c.vencimento}
          hour={c.horaVencimento}
          status={c.status}
          now={sortNow}
        />
        {c.adicional && (
          <ExpiryDate
            date={c.adicional.vencimento}
            hour={c.horaVencimento}
            status={c.status}
            now={sortNow}
          />
        )}
      </td>
      <td className="cli-status">
        <StatusBadge status={cStatus} />
        {contaVencida && (
          <small className="cli-account-overdue">1 conta vencida</small>
        )}
      </td>
      <td className="col-acoes">
        <div className="cli-m-footer">
          {c.telefone ? (
            <span className="cli-m-tel">
              <Icon name="whatsapp" />
              <span className="cli-m-contact-text">
                <small>WhatsApp</small>
                <span>{c.telefone}</span>
              </span>
            </span>
          ) : (
            <span className="cli-m-no-contact">Sem WhatsApp</span>
          )}
        </div>
        <div
          className="cli-acoes"
          role="group"
          aria-label={`Ações de ${c.nome}`}
        >
          <button
            className={`cli-ico-btn ${c.adicional ? 'open-multi-payment' : 'open-payment'}`}
            type="button"
            title="Renovar"
            aria-label={`Renovar ${c.nome}`}
            data-id={c.id}
            data-nome={c.nome}
            data-vencimento={formatDateBr(c.vencimento)}
            data-plano={c.plano}
            data-creditos-plano={planoAtual?.creditoGastos || 1}
            data-periodo={planoAtual?.periodo || 30}
            data-tipo-periodo={planoAtual?.tipo || 'Dias'}
            data-valor={c.valor}
            data-servidor={c.servidor || ''}
            data-telas={c.telas}
            data-creditos={c.creditosGastos || 0}
            data-valor-cred={servidorAtual?.valorCred || 0}
            data-hora={c.horaVencimento || '23:59'}
          >
            <Icon name="renew" />
            <span className="cli-renew-label">Renovar</span>
          </button>
          <div className="cli-menu">
            <button
              className="cli-ico-btn cli-menu-btn"
              type="button"
              aria-haspopup="menu"
              aria-expanded="false"
              title="Mais ações"
              aria-label={`Ações de ${c.nome}`}
            >
              <Icon name="more" />
            </button>
            <div
              className="cli-menu-pop"
              role="menu"
              aria-label="Ações do cliente"
              hidden
            >
              <button
                className="cli-menu-item"
                type="button"
                role="menuitem"
                data-act="msg"
              >
                <span className="cli-menu-icon">
                  <Icon name="message" />
                </span>
                <span>Enviar mensagem</span>
              </button>
              <button
                className="cli-menu-item"
                type="button"
                role="menuitem"
                data-act="edit"
              >
                <span className="cli-menu-icon">
                  <Icon name="edit" />
                </span>
                <span>Editar</span>
              </button>
              <button
                className="cli-menu-item"
                type="button"
                data-client-access={c.id}
                role="menuitem"
              >
                <span className="cli-menu-icon">
                  <Icon name="key" />
                </span>
                <span>Acesso do cliente</span>
              </button>
              {!verArquivados && (
                <button
                  className="cli-menu-item"
                  type="button"
                  data-act="archive"
                  role="menuitem"
                >
                  <span className="cli-menu-icon">
                    <Icon name="archive" />
                  </span>
                  <span>Arquivar</span>
                </button>
              )}
              {verArquivados && (
                <button
                  className="cli-menu-item"
                  type="button"
                  data-act="unarchive"
                  role="menuitem"
                >
                  <span className="cli-menu-icon">
                    <Icon name="archive" />
                  </span>
                  <span>Desarquivar</span>
                </button>
              )}
              <div className="cli-menu-sep" role="separator"></div>
              <button
                className="cli-menu-item"
                type="button"
                role="menuitem"
                data-client-history={c.id}
                data-client-name={c.nome}
              >
                <span className="cli-menu-icon">
                  <Icon name="clock" />
                </span>
                <span>Histórico do cliente</span>
              </button>
              <button
                className="cli-menu-item danger"
                type="button"
                data-act="delete"
                role="menuitem"
              >
                <span className="cli-menu-icon">
                  <Icon name="trash" />
                </span>
                <span>Excluir</span>
              </button>
            </div>
          </div>
          <div className="cli-hidden-actions" hidden>
            <button
              className="open-whatsapp-message"
              type="button"
              data-id={c.id}
              data-nome={c.nome}
              data-user={c.user}
              data-telefone={c.telefone}
              data-vencimento={formatDateBr(c.vencimento)}
              data-plano={c.plano}
              data-valor={formatMoney(c.valor)}
              data-servidor={c.servidor}
            ></button>
            <button
              className="edit-cliente"
              type="button"
              data-adicional={JSON.stringify(c.adicional || null)}
              data-tem-senha={c.temSenha ? '1' : '0'}
              data-id={c.id}
              data-nome={c.nome}
              data-user={c.user}
              data-telefone={c.telefone}
              data-vencimento={formatDateInput(c.vencimento)}
              data-plano={c.plano}
              data-valor={c.valor}
              data-status={c.status}
              data-servidor={c.servidor}
              data-telas={c.telas}
              data-creditos={c.creditosGastos || 0}
              data-forma-pagamento={c.formaPagamento || ''}
              data-email={c.email || ''}
              data-captacao={c.captacao || ''}
              data-indicado-por={c.indicadoPor || ''}
              data-aniversario={formatDateInput(c.aniversario)}
              data-link-m3u={c.linkM3u || ''}
              data-time-cliente={c.timeCliente || ''}
              data-telefone-secundario={c.telefoneSecundario || ''}
              data-observacoes={c.observacoes || ''}
              data-data-inicio={formatDateInput(c.dataInicio)}
              data-hora-vencimento={c.horaVencimento || ''}
              data-dispositivo={c.dispositivo || ''}
              data-aplicativo={c.aplicativo || ''}
              data-pontos={c.pontosFidelidade || 0}
            ></button>
            <form
              method="post"
              action="/clientes"
              className="delete-cliente"
              data-native-submit="1"
            >
              <CsrfInput token={csrfToken} />
              <input
                type="hidden"
                name="action"
                defaultValue="delete_cliente"
              />
              <input type="hidden" name="id" defaultValue={c.id} />
              <input type="hidden" name="origem_teste" value={c.status === 'Teste' ? '1' : '0'} />
              <button type="submit"></button>
            </form>
            {!verArquivados && (
              <form
                method="post"
                action="/clientes"
                className="archive-cliente"
              >
                <CsrfInput token={csrfToken} />
                <input
                  type="hidden"
                  name="action"
                  defaultValue="arquivar_cliente"
                />
                <input type="hidden" name="id" defaultValue={c.id} />
                <button type="submit"></button>
              </form>
            )}
            {verArquivados && (
              <form
                method="post"
                action="/clientes"
                className="unarchive-cliente"
              >
                <CsrfInput token={csrfToken} />
                <input
                  type="hidden"
                  name="action"
                  defaultValue="desarquivar_cliente"
                />
                <input type="hidden" name="id" defaultValue={c.id} />
                <button type="submit"></button>
              </form>
            )}
          </div>
        </div>
      </td>
    </>
  );
});
