import { Fragment } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import type { useClientForm } from './useClientForm.ts';

export function ClientContactFields({ clientForm, mensagens, indicadores = [] }: {
  clientForm: ReturnType<typeof useClientForm>;
  mensagens: any[];
  indicadores?: { id: number; nome: string }[];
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

        <label className="field full">
          <span>Indicado por</span>
          <select className="input" name="indicado_por" defaultValue="">
            <option value="">Ninguém</option>
            {indicadores
              .filter((cliente) => String(cliente.id) !== String(clientForm.clientId))
              .map((cliente) => (
                <option key={cliente.id} value={cliente.id}>
                  {cliente.nome}
                </option>
              ))}
          </select>
          <small className="muted">Quem indicou pode ganhar dias de bônus quando este cliente pagar (configure em Relatórios).</small>
        </label>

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
