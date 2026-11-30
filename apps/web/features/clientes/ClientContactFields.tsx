import { Fragment } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import type { useClientForm } from './useClientForm.ts';

export function ClientContactFields({ clientForm, mensagens }: {
  clientForm: ReturnType<typeof useClientForm>;
  mensagens: any[];
}) {
  const trial = clientForm.status === 'Teste';
  return (
    <div
      className={`tab-panel ${clientForm.tab === 'dados' ? 'active' : ''}`}
      data-tab-panel="dados"
    >
      <div className="client-fields">
        <label className="field full">
          <span>Situação do cadastro</span>
          <select className="input" name="status" value={clientForm.status}
            onChange={(event) => clientForm.setStatus(event.target.value)}>
            <option value="Ativo">Cliente</option>
            <option value="Teste">Cliente em teste</option>
            <option value="Inativo">Inativo</option>
          </select>
          {trial && <small className="muted">Defina o término na aba Plano. O lembrete pode ser ajustado em Automação.</small>}
        </label>
        <label className="field full">
          <span>Nome *</span>
          <input
            className={
              clientForm.errors.nome ? 'input input-error' : 'input'
            }
            name="nome"
            placeholder="Nome completo"
            required
            data-required="1"
            data-tab="dados"
            data-field-label="Nome"
            aria-invalid={Boolean(clientForm.errors.nome)}
            aria-describedby="cliente-error-nome"
          />
          <small
            className="field-error"
            data-error-for="nome"
            id="cliente-error-nome"
            aria-live="polite"
          >
            {clientForm.errors.nome}
          </small>
        </label>

        <div className="field full">
          <label htmlFor="cliente-telefone">WhatsApp *</label>
          <div className="input-icon phone-control">
            <span className="icon-box" aria-hidden="true">
              <Icon name="phone" />
            </span>
            <div className="phone-prefix" data-phone-prefix="">
              <button
                className="phone-prefix-btn"
                type="button"
                data-phone-prefix-toggle=""
                aria-label="Selecionar código do país: +55"
                aria-expanded="false"
                aria-controls="cliente-telefone-prefixos"
              >
                +55
              </button>
              <input
                type="hidden"
                name="telefone_prefixo"
                defaultValue="+55"
                data-phone-prefix-value=""
              />
              <div
                className="phone-prefix-menu"
                id="cliente-telefone-prefixos"
                hidden
              >
                <input
                  className="input phone-prefix-search"
                  type="search"
                  aria-label="Buscar país ou prefixo"
                  placeholder="Buscar país ou prefixo"
                  data-phone-prefix-search=""
                />
                <div
                  className="phone-prefix-list"
                  data-phone-prefix-list=""
                ></div>
              </div>
            </div>
            <input
              className={
                clientForm.errors.telefone
                  ? 'input input-error'
                  : 'input'
              }
              type="tel"
              id="cliente-telefone"
              name="telefone"
              placeholder="(00) 0 0000-0000"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={18}
              required
              data-phone-mask=""
              data-required="1"
              data-tab="dados"
              data-field-label="WhatsApp"
              aria-invalid={Boolean(clientForm.errors.telefone)}
              aria-describedby="cliente-error-telefone"
            />
          </div>
          <small
            className="field-error"
            data-error-for="telefone"
            id="cliente-error-telefone"
            aria-live="polite"
          >
            {clientForm.errors.telefone}
          </small>
        </div>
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
            clientForm.editing && clientForm.clientId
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
              placeholder={clientForm.editing ? '••••••••' : undefined}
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

        <label
          className="switch-field full"
          data-only-new=""
          hidden={clientForm.editing}
        >
          <span>
            <strong>
              <Icon name="message" />
              Enviar mensagem ao cadastrar
            </strong>
          </span>
          <input
            type="checkbox"
            name="enviar_boas_vindas"
            checked={clientForm.sendMessage}
            onChange={clientForm.ignoreChange}
            defaultValue="1"
            className="switch"
            data-toggle-template=""
          />
        </label>
        <label
          className="field full"
          data-template-wrapper=""
          data-only-new=""
          hidden={clientForm.editing || !clientForm.sendMessage}
        >
          <span>Modelo de mensagem *</span>
          <select
            className={
              clientForm.errors.template_boas_vindas
                ? 'input input-error'
                : 'input'
            }
            name="template_boas_vindas"
            value={clientForm.template}
            onChange={clientForm.ignoreChange}
          >
            <option value="">Selecione</option>
            {mensagens.map((m, index) => {
              return (
                <Fragment key={m?.id ?? index}>
                  <option value={m.id}>{m.titulo}</option>
                </Fragment>
              );
            })}
          </select>
        </label>
      </div>
    </div>
  );
}
