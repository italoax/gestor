import { Icon, CsrfInput } from '../../components/ui/primitives.tsx';
import { ClientContactFields } from './ClientContactFields.tsx';
import { ClientPlanFields } from './ClientPlanFields.tsx';
import { ClientAppFields } from './ClientAppFields.tsx';
import type { useClientForm } from './useClientForm.ts';

export function ClientEditorDialog({
  planos,
  servidores,
  mensagens,
  dispositivos,
  aplicativos,
  csrfToken,
  clientForm,
  verTestes,
}: {
  planos: any[];
  servidores: any[];
  mensagens: any[];
  dispositivos: any[];
  aplicativos: any[];
  csrfToken?: string;
  clientForm: ReturnType<typeof useClientForm>;
  verTestes?: boolean;
}) {
  const trial = clientForm.status === 'Teste';
  const step = ['dados', 'plano', 'apps'].indexOf(clientForm.tab);
  const stepLabels = ['Dados do cliente', 'Plano e servidores', 'Aplicativos'];
  return (
    <div
      className="modal-overlay client-modal"
      id="modal-add-cliente"
      aria-hidden="true"
      inert
    >
      <div className="modal modal-lg client-editor">
        <div className="modal-header">
          <h3>
            <Icon name={clientForm.editing ? 'edit' : 'plus'} />
            {clientForm.editing ? 'Editar cliente' : trial ? 'Novo teste' : 'Novo cliente'}
          </h3>
          <button
            className="modal-close"
            type="button"
            data-close-modal=""
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <div className="modal-tabs">
          <button
            className={`tab-btn ${clientForm.tab === 'dados' ? 'active' : ''}`}
            onClick={() => clientForm.setTab('dados')}
            type="button"
            data-tab="dados"
            aria-current={clientForm.tab === 'dados' ? 'step' : undefined}
          >
            <Icon name="users" />
            Dados
            {clientForm.errorCountForTab('dados') > 0 && (
              <span className="tab-error-count" aria-label="campos com erro">
                {clientForm.errorCountForTab('dados')}
              </span>
            )}
          </button>
          <button
            className={`tab-btn ${clientForm.tab === 'plano' ? 'active' : ''}`}
            onClick={() => clientForm.setTab('plano')}
            type="button"
            data-tab="plano"
            aria-current={clientForm.tab === 'plano' ? 'step' : undefined}
          >
            <Icon name="package" />
            Plano
            {clientForm.errorCountForTab('plano') > 0 && (
              <span className="tab-error-count" aria-label="campos com erro">
                {clientForm.errorCountForTab('plano')}
              </span>
            )}
          </button>
          <button
            className={`tab-btn ${clientForm.tab === 'apps' ? 'active' : ''}`}
            onClick={() => clientForm.setTab('apps')}
            type="button"
            data-tab="apps"
            aria-current={clientForm.tab === 'apps' ? 'step' : undefined}
          >
            <Icon name="phone" />
            Apps
            {clientForm.errorCountForTab('apps') > 0 && (
              <span className="tab-error-count" aria-label="campos com erro">
                {clientForm.errorCountForTab('apps')}
              </span>
            )}
          </button>
        </div>
        <div className="client-form-progress">
          <span>
            Etapa {step + 1} de 3 · {stepLabels[step]}
          </span>
          <progress
            value={step + 1}
            max={3}
            aria-label="Progresso do cadastro"
          />
        </div>
        <form
          method="post"
          action="/clientes"
          id="modal-add-cliente-form"
          ref={clientForm.ref}
          data-react-client-form=""
          onReset={clientForm.reset}
          onChange={clientForm.onChange}
          onInput={clientForm.onInput}
          onSubmit={clientForm.onSubmit}
          className="modal-body"
          noValidate
          data-native-submit="1"
          autoComplete="off"
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
        >
          <CsrfInput token={csrfToken} />
          <input
            type="hidden"
            name="action"
            value={clientForm.editing ? 'update_cliente' : 'create_cliente'}
          />
          <input type="hidden" name="id" value={clientForm.clientId} />
          <input type="hidden" name="origem_teste" value={verTestes ? '1' : '0'} />
          <input type="hidden" name="telefone_secundario" defaultValue="" />
          <input type="hidden" name="captacao" defaultValue="" />
          <input type="hidden" name="observacoes" defaultValue="" />
          {Object.keys(clientForm.errors).length > 0 && (
            <div className="client-form-error-summary" role="alert">
              <strong>Confira os campos indicados antes de salvar.</strong>
              <ul>
                {Object.entries(clientForm.errors).map(([name, message]) => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => clientForm.focusField(name)}
                    >
                      {String(message)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ClientContactFields clientForm={clientForm} mensagens={mensagens} />
          <ClientPlanFields clientForm={clientForm} planos={planos} servidores={servidores} />
          <ClientAppFields clientForm={clientForm} dispositivos={dispositivos} aplicativos={aplicativos} />
        </form>
        <div className="modal-footer">
          <button className="btn btn-muted" type="button" data-close-modal="">
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            form="modal-add-cliente-form"
          >
            {clientForm.editing ? 'Salvar' : 'Cadastrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
