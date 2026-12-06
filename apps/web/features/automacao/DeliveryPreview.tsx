'use client';
import { useEffect, useState } from 'react';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { Icon } from '../../components/ui/primitives.tsx';
import { WhatsAppText } from './WhatsAppText.tsx';

export function DeliveryPreview({
  request,
  token,
  onClose,
}: {
  request: string;
  token: string;
  onClose: () => void;
}) {
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    loading: boolean;
    error: string;
    data: any;
  }>({ loading: true, error: '', data: null });
  useEffect(() => {
    const controller = new AbortController();
    const body = new URLSearchParams(request);
    body.set('pagina', String(page));
    body.set('grupo', 'elegiveis'); // a prévia mostra só quem vai receber
    if (date) body.set('data_referencia', date);
    setState({ loading: true, error: '', data: null });
    fetch('/api/automacao/previa', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      body,
      headers: { Accept: 'application/json', 'x-csrf-token': token },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403)
          throw Error(
            'Sua sessão expirou. Recarregue a página para continuar.',
          );
        if (response.status === 429)
          throw Error('Aguarde um pouco antes de atualizar a prévia.');
        const result = await response.json();
        if (!response.ok || !result.ok)
          throw Error(result.error || 'Não foi possível carregar a prévia.');
        if (!Array.isArray(result.clientes) || !result.resumo)
          throw Error('Não foi possível carregar a prévia.');
        if (!controller.signal.aborted)
          setState({ loading: false, error: '', data: result });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            loading: false,
            error:
              error.name === 'TimeoutError'
                ? 'A consulta demorou demais. Tente novamente.'
                : error.message === 'Failed to fetch' ||
                    error instanceof SyntaxError
                  ? 'Não foi possível carregar a prévia. Tente novamente.'
                  : error.message,
            data: null,
          });
      });
    return () => controller.abort();
  }, [request, token, date, page, revision]);
  const result = state.data;

  return (
    <NativeDialog
      title={
        <span className="delivery-preview-title">
          <span className="delivery-preview-title-icon">
            <Icon name="eye" />
          </span>
          Prévia dos envios
        </span>
      }
      width={600}
      className="delivery-preview-dialog"
      onClose={onClose}
      footer={false}
    >
      <div className="modal-body delivery-preview">
        <p className="delivery-preview-intro">
          Confira os destinatários e o conteúdo de cada mensagem antes de ativar
          a regra.
        </p>
        <section
          className="delivery-preview-config"
          aria-label="Configuração da simulação"
        >
          <div className="delivery-preview-rule">
            <span className="delivery-preview-label">Regra selecionada</span>
            <strong>{result?.titulo || 'Consultando regra…'}</strong>
            {result?.horario && (
              <span className="delivery-preview-schedule">
                <Icon name="clock" />
                {result.horario} · Brasília
              </span>
            )}
          </div>
          <div className="delivery-preview-toolbar">
            <label className="field">
              <span>Data de referência</span>
              <input
                className="input"
                type="date"
                aria-label="Data de referência (Brasília)"
                value={date || result?.data || ''}
                onChange={(event) => {
                  setDate(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn-muted"
              disabled={state.loading}
              onClick={() => setRevision((value) => value + 1)}
            >
              <svg
                className="ui-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 7v5h-5M4 17v-5h5M6.1 6.1A8.35 8.35 0 0 1 20 12M4 12a8.35 8.35 0 0 0 13.9 5.9" />
              </svg>
              Atualizar prévia
            </button>
          </div>
        </section>
        <div
          className="delivery-preview-results"
          aria-live="polite"
          aria-busy={state.loading}
        >
          {state.loading ? (
            <div className="delivery-preview-loading" role="status">
              <span className="btn-spinner" /> Preparando sua prévia…
            </div>
          ) : state.error ? (
            <PanelNotice inline error>
              {state.error}
            </PanelNotice>
          ) : (
            result && (
              <>
                <div
                  className="delivery-preview-section-heading"
                  title="A seleção considera os filtros da regra na data escolhida, incluindo quem já recebeu a mensagem."
                >
                  <strong className="delivery-preview-count">
                    {result.resumo.elegiveis === 1
                      ? '1 cliente vai receber'
                      : `${result.resumo.elegiveis} clientes vão receber`}
                  </strong>
                </div>
                {!result.clientes.length ? (
                  <div className="delivery-preview-empty">
                    <span className="delivery-preview-empty-icon">
                      <Icon name="users" />
                    </span>
                    <h4>Ninguém vai receber</h4>
                    <p>Nenhum cliente atende aos filtros dessa data.</p>
                  </div>
                ) : (
                  <div className="delivery-preview-clients">
                    {result.clientes.map((client, index) => (
                      <details
                        key={client.id}
                        className="delivery-preview-client"
                        name="delivery-preview-client" // abrir um fecha o outro
                        open={index === 0 && result.clientes.length <= 3}
                      >
                        <summary>
                          <span
                            className="delivery-preview-avatar"
                            aria-hidden="true"
                          >
                            {String(client.nome)
                              .trim()
                              .slice(0, 1)
                              .toLocaleUpperCase('pt-BR')}
                          </span>
                          <span className="delivery-preview-client-name">
                            <strong>{client.nome}</strong>
                            <small>
                              {client.elegivel
                                ? client.mensagens
                                    .filter((message) => message.cobrancaPix)
                                    .map(
                                      (message) =>
                                        'Cobrança Pix de ' +
                                        Number(message.valor)
                                          .toLocaleString('pt-BR', {
                                            style: 'currency',
                                            currency: 'BRL',
                                          })
                                          .replace(/\s/g, ''),
                                    )[0] || 'Mensagem personalizada'
                                : client.motivos[0] ||
                                  'Fora dos critérios da regra'}
                            </small>
                          </span>
                          {client.mensagens.length > 1 && (
                            <span
                              className="delivery-preview-client-badge"
                              data-eligible={client.elegivel}
                            >
                              {client.mensagens.length} mensagens
                            </span>
                          )}
                          <span
                            className="delivery-preview-chevron"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="delivery-preview-content">
                          {client.avisos.map((warning) => (
                            <PanelNotice
                              key={warning}
                              inline
                              info
                              title="Confira antes de enviar"
                            >
                              {warning}
                            </PanelNotice>
                          ))}
                          {client.motivos.length > 0 && (
                            <div className="delivery-preview-reasons">
                              <span className="delivery-preview-label">
                                {client.elegivel
                                  ? 'Acessos ignorados'
                                  : 'Motivos de exclusão'}
                              </span>
                              <ul>
                                {client.motivos.map((reason) => (
                                  <li key={reason}>{reason}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {client.mensagens.map((message, index) => (
                            <div
                              key={index}
                              className="delivery-preview-message"
                            >
                              {client.mensagens.length > 1 && (
                                <span className="delivery-preview-message-label">
                                  Mensagem {index + 1}
                                </span>
                              )}
                              <div className="msg-editor-chat delivery-preview-chat">
                                <div className="msg-editor-bubble">
                                  {message.anexo && (
                                    <span className="delivery-preview-attachment">
                                      <Icon
                                        name={
                                          { audio: 'music', video: 'video' }[
                                            message.anexo
                                          ] || 'image'
                                        }
                                      />
                                      {{ audio: 'Áudio', video: 'Vídeo' }[
                                        message.anexo
                                      ] || 'Imagem'}{' '}
                                      do template
                                    </span>
                                  )}
                                  {message.texto ? (
                                    <WhatsAppText text={message.texto} />
                                  ) : (
                                    <span className="muted">
                                      {message.anexo === 'audio'
                                        ? 'Áudio sem legenda.'
                                        : message.cobrancaPix
                                          ? 'Você recebeu uma solicitação de pagamento.'
                                          : 'Mensagem sem texto.'}
                                    </span>
                                  )}
                                  <time>{result.horario || '12:00'} ✓✓</time>
                                  {message.cobrancaPix && (
                                    <span className="msg-editor-pix-btn">
                                      <svg
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                      >
                                        <path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z" />
                                      </svg>
                                      Copiar código Pix
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                )}
                {(result.temMais || page > 1) && (
                  <div className="recipients-pagination">
                    <button
                      type="button"
                      className="btn btn-muted"
                      disabled={page === 1}
                      onClick={() => setPage((value) => value - 1)}
                    >
                      Anterior
                    </button>
                    <span>Página {page}</span>
                    <button
                      type="button"
                      className="btn btn-muted"
                      disabled={!result.temMais}
                      onClick={() => setPage((value) => value + 1)}
                    >
                      Próxima
                    </button>
                  </div>
                )}
              </>
            )
          )}
        </div>
      </div>
    </NativeDialog>
  );
}
