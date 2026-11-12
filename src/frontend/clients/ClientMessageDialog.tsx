import { Fragment } from 'react';
import { Icon, CsrfInput } from '../components/ui.tsx';

export function ClientMessageDialog({ mensagens, csrfToken }: { mensagens: any[]; csrfToken?: string }) {
  return (
    <div
      className="modal-overlay client-modal"
      id="modal-send-whatsapp"
      aria-hidden="true"
      inert
    >
      <div className="modal message-editor">
        <div className="modal-header">
          <h3 id="whatsapp-title">Enviar mensagem</h3>
          <button
            className="modal-close"
            type="button"
            data-close-modal=""
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <form
          method="post"
          action="/clientes"
          id="modal-send-whatsapp-form"
          encType="multipart/form-data"
          className="modal-body"
          data-native-submit="1"
          noValidate
        >
          <CsrfInput token={csrfToken} />
          <input type="hidden" name="action" defaultValue="send_whatsapp" />
          <input type="hidden" name="id" defaultValue="" />
          <input type="hidden" name="media_tipo" defaultValue="" />
          <div className="wa-compose-fields">
            <div className="wa-client-box">
              <span className="wa-client-icon">
                <Icon name="users" />
              </span>
              <div>
                <strong data-wa-nome="">—</strong>
                <span className="muted" data-wa-telefone=""></span>
              </div>
            </div>
            <label className="field full">
              <span>Modelo (opcional)</span>
              <select
                className="input"
                name="mensagem_id"
                data-wa-template=""
              >
                <option value="">Sem modelo</option>
                {mensagens.map((m, index) => {
                  return (
                    <Fragment key={m?.id ?? index}>
                      <option value={m.id} data-message={m.mensagem || ''}>
                        {m.titulo}
                      </option>
                    </Fragment>
                  );
                })}
              </select>
            </label>
            <label className="field full">
              <span>Mensagem</span>
              <textarea
                className="input"
                name="mensagem_texto"
                rows={5}
                placeholder="Digite sua mensagem..."
                data-wa-mensagem=""
                aria-describedby="wa-message-error"
              ></textarea>
              <small className="field-error" id="wa-message-error" />
            </label>
            <div className="field full">
              <span>Anexo (opcional)</span>
              <div className="wa-media-btns">
                <button
                  type="button"
                  className="btn btn-muted"
                  data-wa-media="image"
                  aria-pressed="false"
                >
                  <Icon name="image" /> Imagem
                </button>
                <button
                  type="button"
                  className="btn btn-muted"
                  data-wa-media="video"
                  aria-pressed="false"
                >
                  <Icon name="video" /> Vídeo
                </button>
                <button
                  type="button"
                  className="btn btn-muted"
                  data-wa-media="audio"
                  aria-pressed="false"
                >
                  <Icon name="music" /> Áudio
                </button>
                <button
                  type="button"
                  className="btn btn-muted"
                  data-wa-media="document"
                  aria-pressed="false"
                >
                  <Icon name="file" /> Documento
                </button>
              </div>
              <input
                className="input wa-media-file"
                type="file"
                name="media_file"
                aria-label="Arquivo do anexo"
                aria-describedby="wa-media-hint wa-media-error"
                hidden
                disabled
              />
              <small className="muted" id="wa-media-hint" hidden>
                Selecione um arquivo de até 5 MB.
              </small>
              <small className="field-error" id="wa-media-error" />
            </div>
          </div>
        </form>
        <div className="modal-footer">
          <button className="btn btn-muted" type="button" data-close-modal="">
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            form="modal-send-whatsapp-form"
            data-loading-text="Enviando mensagem"
          >
            Enviar
          </button>
        </div>
      </div>
    </div>
  );
}
