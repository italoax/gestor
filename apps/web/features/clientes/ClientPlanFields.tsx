import { Fragment } from 'react';
import { DateInput } from '../../components/ui/DateInput.tsx';
import type { useClientForm } from './useClientForm.ts';

export function ClientPlanFields({ clientForm, planos, servidores }: {
  clientForm: ReturnType<typeof useClientForm>;
  planos: any[];
  servidores: any[];
}) {
  const trial = clientForm.status === 'Teste';
  const hasServer = clientForm.servers.length > 0;
  return (
    <div
      className={`tab-panel client-plan-panel ${clientForm.tab === 'plano' ? 'active' : ''}`}
      data-tab-panel="plano"
    >
      <div className="server-selection">
        <span>
          Servidores (até 2 contas) *
        </span>
        <details
          open
          className="server-picker"
          data-invalid={Boolean(clientForm.errors.servidor)}
          data-servidores-multiselect=""
        >
          <summary
            data-servidores-resumo=""
            aria-invalid={Boolean(clientForm.errors.servidor)}
            aria-describedby="cliente-error-servidor"
          >
            {(clientForm.servers.length === 2 &&
            clientForm.servers[0] === clientForm.servers[1]
              ? `${clientForm.servers[0]} (2 contas)`
              : clientForm.servers.join(' + ')) || 'Selecione os servidores'}
          </summary>
          <div data-servidores-opcoes="" className="server-options">
            {[
              ...new Set([
                ...servidores.map((s) => s.nome),
                ...clientForm.servers,
              ]),
            ].map((name) => (
              <label className="server-option" key={name}>
                <input
                  type="checkbox"
                  value={name}
                  checked={clientForm.servers.includes(name)}
                  disabled={
                    clientForm.servers.length >= 2 &&
                    !clientForm.servers.includes(name)
                  }
                  onChange={(event) =>
                    clientForm.toggleServer(
                      name,
                      (event.target as HTMLInputElement).checked,
                    )
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </details>
        {clientForm.servers.length === 1 && (
          <button
            type="button"
            className="btn btn-muted server-add-account"
            onClick={clientForm.addSameServerAccount}
          >
            + Outra conta em {clientForm.servers[0]}
          </button>
        )}
        <select
          hidden
          name="servidor"
          value={clientForm.servers[0] || ''}
          onChange={clientForm.ignoreChange}
          data-valor-cred-select=""
          aria-invalid={Boolean(clientForm.errors.servidor)}
          aria-describedby="cliente-error-servidor"
          data-required="1"
          data-tab="plano"
          data-field-label="Servidor"
        >
          <option value="">Selecione o servidor</option>
          {servidores.map((s, index) => {
            return (
              <Fragment key={s?.id ?? index}>
                <option
                  value={s.nome}
                  data-valor-cred={s.valorCred || 0}
                >
                  {s.nome}
                </option>
              </Fragment>
            );
          })}
          {clientForm.servers
            .filter((name) => !servidores.some((s) => s.nome === name))
            .map((name) => (
              <option key={name} value={name}>
                {name} (atual)
              </option>
            ))}
        </select>
        <small
          className="field-error"
          data-error-for="servidor"
          id="cliente-error-servidor"
          aria-live="polite"
        >
          {clientForm.errors.servidor}
        </small>
      </div>
      <section
        className="server-access-card"
        aria-labelledby="primary-server-title"
        hidden={!hasServer}
      >
        <h4 id="primary-server-title" data-principal-titulo="">
          {clientForm.accountTitle(0)}
        </h4>

        <div className="client-access-fields">
          <label className="field full">
            <span>Plano *</span>
            <select
              className={
                clientForm.errors.plano ? 'input input-error' : 'input'
              }
              name="plano"
              disabled={!hasServer}
              required={hasServer}
              data-required={hasServer ? '1' : undefined}
              data-tab="plano"
              data-field-label="Plano"
              aria-invalid={Boolean(clientForm.errors.plano)}
              aria-describedby="cliente-error-plano"
            >
              <option value="">Selecione o plano</option>
              {planos
                .filter((p) => p.ativo)
                .map((p, index) => {
                  return (
                    <Fragment key={p?.id ?? index}>
                      <option
                        value={p.nome}
                        data-creditos={p.creditoGastos || 0}
                      >
                        {p.nome}
                      </option>
                    </Fragment>
                  );
                })}
            </select>
            <small
              className="field-error"
              data-error-for="plano"
              id="cliente-error-plano"
              aria-live="polite"
            >
              {clientForm.errors.plano}
            </small>
          </label>
          <label className="field">
            <span>Valor (R$) *</span>
            <input
              className={
                clientForm.errors.valor ? 'input input-error' : 'input'
              }
              type="number"
              step="0.01"
              name="valor"
              min={trial ? '0' : '0.01'}
              placeholder="0,00"
              disabled={!hasServer}
              required={hasServer}
              data-required={hasServer ? '1' : undefined}
              data-tab="plano"
              data-field-label="Valor"
              aria-invalid={Boolean(clientForm.errors.valor)}
              aria-describedby="cliente-error-valor"
            />
            <small
              className="field-error"
              data-error-for="valor"
              id="cliente-error-valor"
              aria-live="polite"
            >
              {clientForm.errors.valor}
            </small>
          </label>
          <label className="field">
            <span>Telas *</span>
            <input
              className={
                clientForm.errors.telas ? 'input input-error' : 'input'
              }
              type="number"
              name="telas"
              defaultValue="1"
              min="1"
              step="1"
              disabled={!hasServer}
              required={hasServer}
              data-required={hasServer ? '1' : undefined}
              data-tab="plano"
              data-field-label="Telas"
              data-telas-input=""
              aria-invalid={Boolean(clientForm.errors.telas)}
              aria-describedby="cliente-error-telas"
            />
            <small
              className="field-error"
              data-error-for="telas"
              id="cliente-error-telas"
              aria-live="polite"
            >
              {clientForm.errors.telas}
            </small>
          </label>
          <label className="field">
            <span>{trial ? 'Data de término do teste *' : 'Vencimento *'}</span>
            <DateInput
              className={
                clientForm.errors.vencimento
                  ? 'input input-error'
                  : 'input'
              }
              name="vencimento"
              placeholder="dd/mm/aaaa"
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              pattern="\d{2}/\d{2}/\d{4}"
              title="Use dd/mm/aaaa"
              disabled={!hasServer}
              required={hasServer}
              data-date-mask=""
              data-required={hasServer ? '1' : undefined}
              data-tab="plano"
              data-field-label="Vencimento"
              aria-invalid={Boolean(clientForm.errors.vencimento)}
              aria-describedby="cliente-error-vencimento"
            />
            <small
              className="field-error"
              data-error-for="vencimento"
              id="cliente-error-vencimento"
              aria-live="polite"
            >
              {clientForm.errors.vencimento}
            </small>
          </label>
          <label className="field">
            <span>{trial ? 'Horário de término do teste *' : 'Horário *'}</span>
            <input
              className={
                clientForm.errors.hora_vencimento
                  ? 'input input-error'
                  : 'input'
              }
              type="time"
              name="hora_vencimento"
              defaultValue="23:59"
              disabled={!hasServer}
              required={hasServer}
              data-required={hasServer ? '1' : undefined}
              data-tab="plano"
              data-field-label="Horário"
              aria-invalid={Boolean(clientForm.errors.hora_vencimento)}
              aria-describedby="cliente-error-hora_vencimento"
            />
            <small
              className="field-error"
              data-error-for="hora_vencimento"
              id="cliente-error-hora_vencimento"
              aria-live="polite"
            >
              {clientForm.errors.hora_vencimento}
            </small>
          </label>
        </div>
        <div className="client-fields server-login">
          <label className="field">
            <span>Usuário</span>
            <input
              className={
                clientForm.errors.user ? 'input input-error' : 'input'
              }
              name="user"
              placeholder="usuario123"
              autoComplete="off"
              data-1p-ignore=""
              data-lpignore="true"
              data-bwignore=""
            />
          </label>
          <div
            className="field password-field"
            data-password-field=""
            data-password-saved-url={
              clientForm.savedPasswords.main && clientForm.clientId
                ? `/api/clientes/${encodeURIComponent(clientForm.clientId)}/senha`
                : undefined
            }
          >
            <label htmlFor="cliente-senha">
              {clientForm.editing ? 'Senha IPTV' : 'Senha'}
            </label>
            <div className="password-control">
              <input
                id="cliente-senha"
                className={
                  clientForm.errors.senha ? 'input input-error' : 'input'
                }
                type="password"
                name="senha"
                maxLength={190}
                placeholder={clientForm.savedPasswords.main ? '••••••••' : undefined}
                autoComplete="off"
                data-1p-ignore=""
                data-lpignore="true"
                data-bwignore=""
              />
              <button
                type="button"
                data-password-toggle=""
                aria-label="Mostrar senha"
                title="Mostrar senha"
                aria-controls="cliente-senha"
                aria-pressed="false"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span data-password-toggle-label="">Mostrar</span>
              </button>
            </div>
            <span
              data-password-feedback=""
              role="status"
              aria-live="polite"
            ></span>
          </div>
        </div>
      </section>
      <section
        className="server-access-card"
        data-plano-adicional=""
        hidden={!clientForm.additional}
      >
        <div className="server-access-head">
          <h4 data-adicional-titulo="">{clientForm.accountTitle(1)}</h4>
          <button
            type="button"
            className="btn btn-muted server-remove-account"
            onClick={clientForm.removeAdditional}
          >
            Remover
          </button>
        </div>
        <label className="field full" hidden>
          <select
            hidden
            name="adicional_servidor"
            value={clientForm.servers[1] || ''}
            onChange={clientForm.ignoreChange}
            aria-invalid={Boolean(clientForm.errors.adicional_servidor)}
            aria-describedby="cliente-error-adicional_servidor"
            disabled={!clientForm.additional}
            required={clientForm.additional}
            data-required={clientForm.additional ? '1' : undefined}
            data-tab="plano"
            data-field-label="Segundo servidor"
          >
            <option value="">Selecione</option>
            {servidores.map((s, index) => {
              return (
                <Fragment key={s?.id ?? index}>
                  <option value={s.nome}>{s.nome}</option>
                </Fragment>
              );
            })}
            {clientForm.servers
              .filter(
                (name) => !servidores.some((s) => s.nome === name),
              )
              .map((name) => (
                <option key={name} value={name}>
                  {name} (atual)
                </option>
              ))}
          </select>
        </label>
        <div className="client-access-fields">
          <label className="field full">
            <span>Plano *</span>
            <select
              className={
                clientForm.errors.adicional_plano
                  ? 'input input-error'
                  : 'input'
              }
              name="adicional_plano"
              aria-invalid={Boolean(clientForm.errors.adicional_plano)}
              aria-describedby="cliente-error-adicional_plano"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="plano"
              data-field-label="Plano do segundo servidor"
            >
              <option value="">Selecione</option>
              {planos
                .filter((p) => p.ativo)
                .map((p, index) => {
                  return (
                    <Fragment key={p?.id ?? index}>
                      <option value={p.nome}>{p.nome}</option>
                    </Fragment>
                  );
                })}
            </select>
            <small
              className="field-error"
              data-error-for="adicional_plano"
              id="cliente-error-adicional_plano"
              aria-live="polite"
            >
              {clientForm.errors.adicional_plano}
            </small>
          </label>
          <label className="field">
            <span>Valor (R$) *</span>
            <input
              className={
                clientForm.errors.adicional_valor
                  ? 'input input-error'
                  : 'input'
              }
              type="number"
              min="0.01"
              step="0.01"
              name="adicional_valor"
              placeholder="0,00"
              aria-invalid={Boolean(clientForm.errors.adicional_valor)}
              aria-describedby="cliente-error-adicional_valor"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="plano"
              data-field-label="Valor do segundo servidor"
            />
            <small
              className="field-error"
              data-error-for="adicional_valor"
              id="cliente-error-adicional_valor"
              aria-live="polite"
            >
              {clientForm.errors.adicional_valor}
            </small>
          </label>
          <label className="field">
            <span>Telas *</span>
            <input
              className={
                clientForm.errors.adicional_telas
                  ? 'input input-error'
                  : 'input'
              }
              type="number"
              min="1"
              step="1"
              name="adicional_telas"
              defaultValue="1"
              aria-invalid={Boolean(clientForm.errors.adicional_telas)}
              aria-describedby="cliente-error-adicional_telas"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="plano"
              data-field-label="Telas do segundo servidor"
            />
            <small
              className="field-error"
              data-error-for="adicional_telas"
              id="cliente-error-adicional_telas"
              aria-live="polite"
            >
              {clientForm.errors.adicional_telas}
            </small>
          </label>
          <label className="field full">
            <span>Vencimento *</span>
            <input
              className={
                clientForm.errors.adicional_vencimento
                  ? 'input input-error'
                  : 'input'
              }
              type="date"
              name="adicional_vencimento"
              aria-invalid={Boolean(
                clientForm.errors.adicional_vencimento,
              )}
              aria-describedby="cliente-error-adicional_vencimento"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="plano"
              data-field-label="Vencimento do segundo servidor"
            />
            <small
              className="field-error"
              data-error-for="adicional_vencimento"
              id="cliente-error-adicional_vencimento"
              aria-live="polite"
            >
              {clientForm.errors.adicional_vencimento}
            </small>
          </label>
        </div>
        <div className="client-fields server-login">
          <label className="field">
            <span>Usuário</span>
            <input
              className="input"
              name="adicional_user"
              maxLength={120}
              placeholder="usuario123"
              autoComplete="off"
              data-1p-ignore=""
              data-lpignore="true"
              data-bwignore=""
              disabled={!clientForm.additional}
            />
          </label>
          <div
            className="field password-field"
            data-password-field=""
            data-password-saved-url={
              clientForm.savedPasswords.additional && clientForm.clientId
                ? `/api/clientes/${encodeURIComponent(clientForm.clientId)}/senha?conta=2`
                : undefined
            }
          >
            <label htmlFor="cliente-adicional-senha">Senha</label>
            <div className="password-control">
              <input
                id="cliente-adicional-senha"
                className="input"
                type="password"
                name="adicional_senha"
                maxLength={190}
                placeholder={clientForm.savedPasswords.additional ? '••••••••' : undefined}
                autoComplete="off"
                data-1p-ignore=""
                data-lpignore="true"
                data-bwignore=""
                disabled={!clientForm.additional}
              />
              <button
                type="button"
                data-password-toggle=""
                aria-label="Mostrar senha"
                title="Mostrar senha"
                aria-controls="cliente-adicional-senha"
                aria-pressed="false"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span data-password-toggle-label="">Mostrar</span>
              </button>
            </div>
            <span
              data-password-feedback=""
              role="status"
              aria-live="polite"
            ></span>
          </div>
        </div>
      </section>
      <div className="server-total">
        <span>Total por renovação</span>
        <strong data-cadastro-total="">
          {clientForm.total.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL',
          })}
        </strong>
      </div>
      <div className="client-fields server-payment" hidden={trial}>
        <label className="field">
          <span>Pagamento *</span>
          <select
            className={
              clientForm.errors.forma_pagamento
                ? 'input input-error'
                : 'input'
            }
            name="forma_pagamento"
            disabled={trial}
            data-required={trial ? undefined : '1'}
            data-tab="plano"
            data-field-label="Pagamento"
            aria-invalid={Boolean(clientForm.errors.forma_pagamento)}
            aria-describedby="cliente-error-forma_pagamento"
          >
            <option value="">Selecione</option>
            <option>PIX</option>
            <option>Dinheiro</option>
            <option>Cartão</option>
          </select>

          <small
            className="field-error"
            data-error-for="forma_pagamento"
            id="cliente-error-forma_pagamento"
            aria-live="polite"
          >
            {clientForm.errors.forma_pagamento}
          </small>
        </label>
        <label
          className="switch-field full"
          data-only-new=""
          hidden={clientForm.editing}
        >
          <span>
            <strong>Registrar pagamento e baixar créditos</strong>
          </span>
          <input
            type="checkbox"
            name="registrar_pagamento"
            disabled={trial}
            defaultValue="1"
            className="switch"
            defaultChecked
          />
        </label>
      </div>
      <input
        type="hidden"
        name="creditos_gastos"
        defaultValue="1"
        data-creditos-input=""
      />
      <input type="hidden" name="planos_form" defaultValue="1" />
      <input
        type="checkbox"
        name="tem_plano_adicional"
        checked={clientForm.additional}
        readOnly
        defaultValue="1"
        data-toggle-adicional=""
        hidden
      />
    </div>
  );
}
