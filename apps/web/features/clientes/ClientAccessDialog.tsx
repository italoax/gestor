import { Icon, CsrfInput } from '../../components/ui/primitives.tsx';

export function ClientAccessDialog({ csrfToken }: { csrfToken?: string }) {
  return (
    <div
      className="modal-overlay client-modal"
      id="modal-client-access"
      aria-hidden="true"
      inert
    >
      <div className="modal modal-sm access-dialog">
        <div className="modal-header">
          <h3>Acesso do cliente</h3>
          <button
            className="modal-close"
            type="button"
            data-close-modal=""
            aria-label="Fechar"
          >
            &times;
          </button>
        </div>
        <div className="modal-body">
          <CsrfInput token={csrfToken} />
          <div className="access-identity">
            <span className="access-client-icon">
              <Icon name="users" />
            </span>
            <div>
              <h3 data-access-name=""></h3>
              <p data-access-user=""></p>
            </div>
            <span
              className="access-state"
              data-access-state=""
              role="status"
              aria-live="polite"
            ></span>
          </div>
          <div
            className="access-notice"
            data-access-notice=""
            role="status"
            aria-live="polite"
          ></div>
          <div className="access-actions" data-access-actions="" hidden>
            <input
              className="input access-link"
              data-access-link=""
              readOnly
              hidden
              aria-label="Link de acesso do cliente"
            />
            <p className="access-hint">
              Link pessoal, com entrada sem senha.
            </p>
            <div className="access-setting">
              <div>
                <strong>Acesso à conta</strong>
              </div>
              <button
                type="button"
                className="btn btn-muted"
                data-access-toggle=""
              ></button>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-muted" type="button" data-close-modal="">
            Fechar
          </button>
          <button
            type="button"
            className="btn btn-primary access-copy"
            data-access-copy=""
            disabled
          >
            Copiar link
          </button>
        </div>
      </div>
    </div>
  );
}
