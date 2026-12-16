'use client';
import { useEffect, useRef, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { confirmPanelAction } from '../../lib/browser/panel-feedback.ts';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { publishWhatsappState } from '../../lib/browser/whatsapp-indicator.ts';

const connected = (state) => state?.connected || state?.status === 'conectado';
const sessionExpiredMessage =
  'Sua sessão expirou. Recarregue a página para entrar novamente.';
const labels = {
  conectado: 'Conectado',
  desconectado: 'Desconectado',
  qr: 'Aguardando QR Code',
  pairing: 'Aguardando código',
  iniciando: 'Iniciando...',
  reconectando: 'Reconectando...',
  erro: 'Erro',
};
function phone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  if (/^55\d{10,11}$/.test(digits)) {
    const rest = digits.slice(4),
      split = rest.length - 4;
    return `+55 (${digits.slice(2, 4)}) ${rest.slice(0, split)}-${rest.slice(split)}`;
  }
  return '+' + digits;
}
// Último estado estável, para a página abrir já com a informação certa.
const cacheKey = (id) => `gestor:wa-last:${id}`;
function readCachedState(id) {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null');
    if (saved && Date.now() - saved.at < 7 * 86400000) return saved.state;
  } catch {
    /* Sem cache, a página verifica normalmente. */
  }
  return null;
}
function saveCachedState(id, state) {
  try {
    if (!['conectado', 'desconectado'].includes(state?.status)) return;
    const { status, connected, number, pushName } = state;
    localStorage.setItem(
      cacheKey(id),
      JSON.stringify({
        at: Date.now(),
        state: { status, connected, number, pushName },
      }),
    );
  } catch {
    /* Armazenamento indisponível: apenas não guarda. */
  }
}
function CallBlock({ device, token }: { device?: any; token?: string }) {
  const submit = useNativeSubmit();
  return (
    <form
      method="post"
      action="/whatsapp"
      className="wa-bloq-form"
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="toggle_bloqueio" />
      <input type="hidden" name="id" value={device.id} />
      <input
        type="checkbox"
        className="switch"
        name="bloqueio_chamadas"
        value="1"
        defaultChecked={Boolean(Number(device.bloqueioChamadas))}
        onChange={(event) => event.currentTarget.form.requestSubmit()}
        aria-label="Bloqueio de chamadas"
      />
    </form>
  );
}
function AutoReplyToggle({ device, token }: { device?: any; token?: string }) {
  const submit = useNativeSubmit();
  return (
    <form method="post" action="/whatsapp" className="wa-bloq-form" onSubmit={submit}>
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="toggle_resposta" />
      <input type="hidden" name="id" value={device.id} />
      <input
        type="checkbox"
        className="switch"
        name="resposta_automatica"
        value="1"
        defaultChecked={Boolean(Number(device.respostaAutomatica))}
        onChange={(event) => event.currentTarget.form.requestSubmit()}
        aria-label="Resposta automática"
      />
    </form>
  );
}
function WhatsAppDevice({
  device,
  token,
  stateKey,
}: {
  device?: any;
  token?: string;
  stateKey?: string;
}) {
  // O servidor já envia o estado atual; o cache local cobre só a falta dele.
  const [state, setState] = useState(device.initialState ?? null);
  const [checking, setChecking] = useState(!device.initialState);
  const [open, setOpen] = useState(false);
  // QR Code para quem tem outra tela; código para quem está só no celular.
  const [mode, setMode] = useState<'qr' | 'code'>('qr');
  const [pairNumber, setPairNumber] = useState('');
  const [askNumber, setAskNumber] = useState(false);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const pending = useRef(false),
    actionController = useRef(null),
    alive = useRef(false);
  useEffect(() => {
    if (device.initialState) return;
    const cached = readCachedState(device.id);
    if (!cached) return;
    setState((current) => current ?? cached);
    setChecking(false);
  }, [device.id, device.initialState]);
  useEffect(() => {
    if (!checking && state) saveCachedState(device.id, state);
    if (!checking && state && stateKey)
      publishWhatsappState(stateKey, Number(device.id), state);
  }, [state, checking, stateKey, device.id]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      actionController.current?.abort();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      const startedAt = revision.current;
      try {
        if (
          !document.hidden &&
          !pending.current &&
          (!window.gestorPolling || window.gestorPolling.canFetch())
        ) {
          const response = await fetch(`/whatsapp/status?device=${device.id}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(20000),
            ]),
          });
          window.gestorPolling?.recordResponse(response);
          if (response.redirected || response.status === 401)
            throw new Error(sessionExpiredMessage);
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (
            !result ||
            (typeof result.connected !== 'boolean' &&
              !Object.hasOwn(labels, result.status))
          )
            throw new Error();
          if (!controller.signal.aborted && startedAt === revision.current) {
            setState({
              ...result,
              status: Object.hasOwn(labels, result.status)
                ? result.status
                : result.connected
                  ? 'conectado'
                  : 'desconectado',
            });
            setChecking(false);
          }
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          !pending.current &&
          startedAt === revision.current
        ) {
          setState((current) => ({
            ...current,
            status: connected(current) ? current.status : 'erro',
            lastError:
              error instanceof Error && error.message === sessionExpiredMessage
                ? sessionExpiredMessage
                : 'Não foi possível verificar a conexão. Tentaremos novamente.',
          }));
          setChecking(false);
        }
      }
      if (!controller.signal.aborted)
        timer = setTimeout(poll, open ? 3000 : 12000);
    }
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [device.id, open]);
  async function request(op: 'connect' | 'disconnect' | 'pair', body?: object) {
    const disconnect = op === 'disconnect';
    pending.current = true;
    revision.current += 1;
    setBusy(true);
    if (!disconnect) setState({ status: 'iniciando' });
    actionController.current = new AbortController();
    try {
      const response = await fetch(`/whatsapp/device/${device.id}/${op}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'x-csrf-token': token,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.any([
          actionController.current.signal,
          AbortSignal.timeout(45000),
        ]),
      });
      if (response.redirected)
        throw new Error('Sua sessão expirou. Recarregue a página.');
      const result = await response.json();
      if (!response.ok || result.status === 'erro')
        throw new Error(
          result.lastError ||
            'Não foi possível alterar a conexão. Tente novamente.',
        );
      if (alive.current)
        setState({ ...result, disconnectedByUser: disconnect });
    } catch (error) {
      if (alive.current)
        setState((current) => ({
          ...current,
          status: 'erro',
          lastError:
            error.message ||
            'Não foi possível alterar a conexão. Tente novamente.',
        }));
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function operate() {
    if (pending.current || checking) return;
    if (connected(state)) {
      if (await confirmPanelAction('Desconectar este WhatsApp?'))
        await request('disconnect');
      return;
    }
    const waiting = ['qr', 'pairing', 'iniciando', 'reconectando'].includes(
      state?.status,
    );
    // No celular não dá para escanear a própria tela: abre direto no código.
    const phoneOnly = matchMedia(
      '(max-width: 600px), (pointer: coarse)',
    ).matches;
    const nextMode = waiting
      ? state?.pairingCode
        ? 'code'
        : mode
      : phoneOnly
        ? 'code'
        : 'qr';
    setMode(nextMode);
    setOpen(true);
    if (!waiting && nextMode === 'qr') await request('connect');
  }
  function chooseMode(next: 'qr' | 'code') {
    setMode(next);
    if (next === 'qr' && !state?.qrCode && !pending.current)
      void request('connect');
  }
  function pair(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    setAskNumber(false);
    void request('pair', { number: pairNumber });
  }
  const isConnected = !checking && connected(state);
  // Conexão iniciada e esperando o celular: o botão reabre o QR Code.
  const awaiting =
    !checking &&
    !busy &&
    ['qr', 'pairing', 'iniciando', 'reconectando'].includes(state?.status);
  const tone = checking
    ? 'checking'
    : isConnected
      ? 'on'
      : state?.status === 'erro'
        ? 'err'
        : awaiting
          ? 'wait'
          : 'off';
  useEffect(() => {
    if (open && isConnected) setOpen(false);
  }, [open, isConnected]);
  const visualState =
    !busy && state?.status === 'erro'
      ? 'error'
      : isConnected
        ? 'connected'
        : !busy && state?.qrCode
          ? 'ready'
          : !busy && state?.pairingCode
            ? 'pairing'
            : 'loading';
  const connectionTitle = {
    loading:
      state?.status === 'reconectando'
        ? 'Restabelecendo conexão'
        : 'Preparando sua conexão',
    error: 'Não foi possível conectar',
    connected: 'WhatsApp conectado',
    pairing: 'Seu código de conexão',
  }[visualState];
  const connectionDescription = {
    loading: 'O QR Code aparecerá aqui em instantes.',
    error: state?.lastError || 'Tente novamente para gerar um novo QR Code.',
    connected: 'Tudo pronto para enviar suas mensagens.',
    pairing: 'Digite este código no WhatsApp do seu celular.',
  }[visualState];
  const connectionStatus = {
    loading: 'Conectando ao WhatsApp',
    ready: 'Pronto para escanear · atualiza sozinho',
    error: 'Conexão interrompida',
    connected: 'Conexão confirmada',
    pairing: 'Aguardando confirmação no celular',
  }[visualState];
  return (
    <>
      <div
        className="wa-device"
        data-whatsapp-device={device.id}
        data-tone={tone}
      >
        <div className="wa-device-main">
          <div className="wa-device-head">
            <span className="wa-device-ico" aria-hidden="true">
              <Icon name="whatsapp" />
            </span>
            <div className="wa-device-info">
              <strong>WhatsApp</strong>
              <small className={isConnected ? 'connected' : ''}>
                {checking ? (
                  <span className="wa-skeleton" aria-hidden="true" />
                ) : isConnected ? (
                  [phone(state.number), state.pushName]
                    .filter(Boolean)
                    .join(' · ') || 'Número conectado'
                ) : (
                  'Nenhum número conectado'
                )}
              </small>
            </div>
            {!checking && (
              <span className={`wa-status-pill ${tone}`} role="status">
                <i aria-hidden="true" />
                {labels[state.status] ||
                  (isConnected ? 'Conectado' : 'Desconectado')}
              </span>
            )}
          </div>
          <p className="wa-device-note">
            {checking ? (
              <span className="wa-skeleton wide" aria-hidden="true" />
            ) : isConnected ? (
              'Cobranças, avisos e mensagens automáticas saem por este número.'
            ) : (
              'Conecte um número para enviar cobranças, avisos e mensagens automáticas.'
            )}
          </p>
          <button
            className={`wa-connect-btn ${isConnected ? 'is-on' : ''} ${checking ? 'is-skeleton' : busy ? 'is-loading' : ''}`}
            type="button"
            disabled={busy || checking}
            aria-busy={checking || busy}
            aria-label={checking ? 'Verificando conexão' : undefined}
            aria-live="polite"
            onClick={operate}
          >
            {checking ? null : busy ? (
              <>
                <span className="btn-spinner" aria-hidden="true" />
                {isConnected ? 'Desconectando...' : 'Conectando...'}
              </>
            ) : isConnected ? (
              'Desconectar'
            ) : awaiting ? (
              <>
                <Icon name="eye" />{' '}
                {state?.pairingCode ? 'Mostrar código' : 'Mostrar QR Code'}
              </>
            ) : (
              <>
                <Icon name="whatsapp" /> Conectar WhatsApp
              </>
            )}
          </button>
          {state?.lastError && (
            <PanelNotice inline error>
              {state.lastError}
            </PanelNotice>
          )}
        </div>
        <div className="wa-device-foot">
          <span className="wa-foot-copy">
            <strong>Recusar ligações</strong>
            <small>Recusa automaticamente as chamadas recebidas.</small>
          </span>
          <CallBlock device={device} token={token} />
        </div>
        <div className="wa-device-foot">
          <span className="wa-foot-copy">
            <strong>Resposta automática</strong>
            <small>
              Cliente que mandar "pix" ou "renovar" recebe a cobrança na hora;
              quem perguntar o "vencimento" recebe a data. Só responde números
              cadastrados em Clientes.
            </small>
          </span>
          <AutoReplyToggle device={device} token={token} />
        </div>
      </div>
      {open && (
        <NativeDialog
          title="Conectar WhatsApp"
          className="wa-connect-modal"
          width={720}
          footer={false}
          onClose={() => setOpen(false)}
        >
          <div className="modal-body wa-connect-body">
            <div className="wa-mode" role="group" aria-label="Forma de conexão">
              {[
                ['qr', 'QR Code'],
                ['code', 'Código pelo número'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => chooseMode(value as 'qr' | 'code')}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="wa-qr-col">
              {mode === 'qr' ? (
                <>
                  <div
                    className={`wa-qr-box is-${visualState}`}
                    aria-busy={visualState === 'loading'}
                  >
                    {visualState === 'ready' ? (
                      <img
                        className="wa-qr-img"
                        src={state.qrCode}
                        alt="QR Code para conectar o WhatsApp"
                      />
                    ) : (
                      <div
                        className="wa-qr-placeholder"
                        role="status"
                        aria-live="polite"
                      >
                        <span className="wa-qr-symbol" aria-hidden="true">
                          <Icon name="phone" />
                        </span>
                        <strong className="wa-qr-title">
                          {connectionTitle}
                        </strong>
                        <p className="wa-qr-description">
                          {connectionDescription}
                        </p>
                        {visualState === 'loading' && (
                          <span className="wa-qr-progress" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div
                    className={`wa-qr-foot is-${visualState}`}
                    role="status"
                    aria-live="polite"
                  >
                    <span className="wa-connection-dot" aria-hidden="true" />
                    {connectionStatus}
                  </div>
                </>
              ) : state?.pairingCode && !busy && !askNumber ? (
                <div className="wa-code-box" role="status" aria-live="polite">
                  <span>Digite no celular</span>
                  <strong className="wa-pairing-code">
                    {String(state.pairingCode).replace(
                      /^(.{4})(.{4})$/,
                      '$1-$2',
                    )}
                  </strong>
                  <small>Aguardando confirmação no celular…</small>
                  <button
                    type="button"
                    className="wa-code-again"
                    onClick={() => setAskNumber(true)}
                  >
                    Usar outro número
                  </button>
                </div>
              ) : (
                <form className="wa-code-form" onSubmit={pair}>
                  <label htmlFor={`wa-pair-${device.id}`}>
                    Número do WhatsApp com DDD
                  </label>
                  <input
                    id={`wa-pair-${device.id}`}
                    className="input"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="(11) 98765-4321"
                    value={pairNumber}
                    onChange={(event) => setPairNumber(event.target.value)}
                    disabled={busy}
                    required
                  />
                  <button
                    className="btn btn-primary"
                    type="submit"
                    disabled={busy || pairNumber.replace(/\D/g, '').length < 10}
                  >
                    {busy ? (
                      <>
                        <span className="btn-spinner" aria-hidden="true" />{' '}
                        Gerando código...
                      </>
                    ) : (
                      'Gerar código'
                    )}
                  </button>
                  {state?.status === 'erro' && state.lastError && !busy && (
                    <p className="wa-code-error" role="alert">
                      {state.lastError}
                    </p>
                  )}
                </form>
              )}
            </div>
            <div className="wa-steps-col">
              <ol className="wa-steps">
                <li>
                  <span>
                    Abra o <b>WhatsApp</b> no celular do número que vai enviar
                    as mensagens.
                  </span>
                </li>
                <li>
                  <span>
                    Toque em <b>⋮</b> (Android) ou <b>Configurações</b> (iPhone)
                    e entre em <b>Dispositivos conectados</b>.
                  </span>
                </li>
                {mode === 'qr' ? (
                  <li>
                    <span>
                      Toque em <b>Conectar dispositivo</b> e aponte a câmera
                      para o QR Code.
                    </span>
                  </li>
                ) : (
                  <li>
                    <span>
                      Toque em <b>Conectar dispositivo</b>, depois em{' '}
                      <b>Conectar com número de telefone</b>, e digite o código.
                    </span>
                  </li>
                )}
              </ol>
              {mode === 'qr' && state?.status === 'erro' && !busy && (
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void request('connect')}
                >
                  Tentar novamente
                </button>
              )}
            </div>
          </div>
        </NativeDialog>
      )}
    </>
  );
}
export function WhatsAppScreen({ data }: { data?: any }) {
  return (
    <NativePanel data={data} path="/whatsapp">
      <div className="container page-whatsapp" data-react-page="whatsapp">
        {!data.devices.length ? (
          <div className="cli-empty">
            <h3>Conexão sendo preparada…</h3>
            <p className="muted">Recarregue a página em alguns segundos.</p>
          </div>
        ) : (
          <div className="wa-list">
            {data.devices.map((device) => (
              <WhatsAppDevice
                key={device.id}
                device={device}
                token={data.page.csrfToken}
                stateKey={
                  device.id === data.devices[0].id
                    ? `gestor:wa-state:${data.user.id}`
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </div>
    </NativePanel>
  );
}
