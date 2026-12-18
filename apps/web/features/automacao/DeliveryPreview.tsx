'use client';
import { useEffect, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { Icon } from '../../components/ui/primitives.tsx';
import { WhatsAppText } from './WhatsAppText.tsx';

async function loadPreview(
  body: URLSearchParams,
  token: string,
  signal: AbortSignal,
) {
  try {
    const response = await fetch('/api/automacao/previa', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      body,
      headers: { Accept: 'application/json', 'x-csrf-token': token },
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    });
    if (response.status === 401 || response.status === 403)
      throw Error('Sua sessão expirou. Recarregue a página para continuar.');
    if (response.status === 429)
      throw Error('Aguarde um pouco antes de atualizar a prévia.');
    const result = await response.json();
    if (!response.ok || !result.ok)
      throw Error(result.error || 'Não foi possível carregar a prévia.');
    if (!Array.isArray(result.clientes) || !result.resumo)
      throw Error('Não foi possível carregar a prévia.');
    return result;
  } catch (error) {
    if (error.name === 'TimeoutError')
      throw Error('A consulta demorou demais. Tente novamente.');
    if (error instanceof TypeError || error instanceof SyntaxError)
      throw Error('Não foi possível carregar a prévia. Tente novamente.');
    throw error;
  }
}

function ClientInitial({ name }: { name: string }) {
  return (
    <span className="delivery-preview-avatar" aria-hidden="true">
      {String(name).trim().slice(0, 1).toLocaleUpperCase('pt-BR')}
    </span>
  );
}

// As mensagens de um cliente, como chegam no WhatsApp.
function ClientMessages({ client, horario }: { client: any; horario: string }) {
  return (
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
              <time>{horario || '12:00'} ✓✓</time>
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
  );
}

// Um cliente da lista de pendentes; a mensagem é buscada ao abrir o nome.
export function PendingClient({
  client,
  ruleId,
  token,
  defaultOpen,
}: {
  client: { id: number; nome: string };
  ruleId: number;
  token: string;
  defaultOpen: boolean;
}) {
  const [opened, setOpened] = useState(defaultOpen);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ error: string; data: any }>({
    error: '',
    data: null,
  });
  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    const body = new URLSearchParams({
      id: String(ruleId),
      cliente_id: String(client.id),
    });
    setState({ error: '', data: null });
    loadPreview(body, token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ error: '', data });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ error: error.message, data: null });
      });
    return () => controller.abort();
  }, [opened, ruleId, client.id, token, revision]);
  const found = state.data?.clientes.find((row) => row.id === client.id);
  return (
    <details
      className="delivery-preview-client"
      name="pending-client" // abrir um fecha o outro
      open={defaultOpen}
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        <ClientInitial name={client.nome} />
        <span className="delivery-preview-client-name">
          <strong>{client.nome}</strong>
        </span>
        <span className="delivery-preview-chevron" aria-hidden="true" />
      </summary>
      {found ? (
        <ClientMessages client={found} horario={state.data.horario} />
      ) : (
        <div className="delivery-preview-content">
          {state.error ? (
            <>
              <PanelNotice inline error>
                {state.error}
              </PanelNotice>
              <button
                type="button"
                className="btn btn-muted"
                onClick={() => setRevision((value) => value + 1)}
              >
                Tentar novamente
              </button>
            </>
          ) : (
            <p className="recipients-state" role="status">
              {state.data
                ? 'Este cliente não atende mais à regra.'
                : 'Carregando mensagem...'}
            </p>
          )}
        </div>
      )}
    </details>
  );
}

// Mostra, dentro da aba Clientes do editor, quem vai receber e cada mensagem.
export function DeliveryPreview({
  request,
  token,
}: {
  request: string;
  token: string;
}) {
  const [date, setDate] = useState('');
  // Ao mudar um filtro, a lista volta para a primeira página.
  const [paging, setPaging] = useState({ request, page: 1 });
  const page = paging.request === request ? paging.page : 1;
  const setPage = (value: number) => setPaging({ request, page: value });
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
    // A lista anterior fica na tela até a nova chegar.
    setState(({ data }) => ({ loading: true, error: '', data }));
    loadPreview(body, token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ loading: false, error: '', data });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ loading: false, error: error.message, data: null });
      });
    return () => controller.abort();
  }, [request, token, date, page, revision]);
  const result = state.data;

  return (
    <section className="delivery-preview" aria-label="Prévia dos envios">
      <div className="delivery-preview-config">
        <strong
          className="delivery-preview-count"
          title="A seleção considera os filtros da regra na data escolhida."
        >
          {!result || state.loading
            ? 'Quem vai receber'
            : result.resumo.elegiveis === 1
              ? '1 cliente vai receber'
              : `${result.resumo.elegiveis} clientes vão receber`}
        </strong>
        <div className="delivery-preview-toolbar">
          <label className="field">
            <span>Data de referência</span>
            <input
              className="input"
              type="date"
              form="" // fora do formulário: não é um campo da regra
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
      </div>
      <div
        className="delivery-preview-results"
        aria-live="polite"
        aria-busy={state.loading}
      >
        {state.loading && !result ? (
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
                        <ClientInitial name={client.nome} />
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
                      <ClientMessages
                        client={client}
                        horario={result.horario}
                      />
                    </details>
                  ))}
                </div>
              )}
              {(result.temMais || page > 1) && (
                <div className="recipients-pagination">
                  <button
                    type="button"
                    className="btn btn-muted"
                    disabled={state.loading || page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Anterior
                  </button>
                  <span>Página {page}</span>
                  <button
                    type="button"
                    className="btn btn-muted"
                    disabled={state.loading || !result.temMais}
                    onClick={() => setPage(page + 1)}
                  >
                    Próxima
                  </button>
                </div>
              )}
            </>
          )
        )}
      </div>
    </section>
  );
}
