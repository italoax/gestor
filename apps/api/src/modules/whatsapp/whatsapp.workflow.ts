import {
  workflowResult,
  raiseWorkflowError,
} from '../../core/web/workflowReply.ts';
export function createWhatsappWorkflow({
  env,
  execute,
  queryOne,
  queryRows,
  appTodayIso,
  ensureCobrancasEnviosTable,
  ensureAutoReplySchema = async () => {},
  fetch: requestFetch = globalThis.fetch,
}) {
  const fetch = requestFetch;
  function sessionApiUrl(pathTemplate, session) {
    if (!env.whatsapp.sessionApiUrl) return '';
    const s = encodeURIComponent(session);
    const path = pathTemplate
      .replace(/\\\{/g, '{')
      .replace(/\\\}/g, '}')
      .replace(/\{\s*session\s*\}/gi, s)
      .replace(/:session\b/gi, s)
      .replace(/\[\s*session\s*\]/gi, s);
    return `${env.whatsapp.sessionApiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }
  function sessionApiHeaders() {
    const token = env.whatsapp.sessionApiToken.trim();
    return token ? { Authorization: `Bearer ${token}`, token } : {};
  }
  function traduzirErroWhatsapp(error) {
    const message = String(
      error instanceof Error ? error.message : (error ?? ''),
    ).trim();
    if (!message) return '';
    if (/QR refs attempts ended/i.test(message))
      return 'O QR Code expirou. Gere um novo e leia assim que aparecer.';
    if (
      /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network|abort/i.test(
        message,
      )
    )
      return 'Não foi possível conectar à API do WhatsApp.';
    if (/unauthorized|forbidden|invalid token|token/i.test(message))
      return 'Token da API do WhatsApp inválido ou ausente.';
    if (/not found|Cannot GET|Cannot POST/i.test(message))
      return 'Endpoint da API do WhatsApp não encontrado.';
    if (/session.*not.*found|no session/i.test(message))
      return 'Sessão não encontrada. Clique em Conectar para criar.';
    return message;
  }
  function normalizeSessionState(data, session) {
    const json = typeof data === 'object' && data !== null ? data : {};
    const rawStatus = String(
      json.status ??
        json.state ??
        (json.connected === true
          ? 'conectado'
          : json.connected === false
            ? 'desconectado'
            : 'desconhecido'),
    )
      .trim()
      .toLowerCase();
    const status = [
      'connected',
      'open',
      'islogged',
      'authenticated',
      'ready',
      'conectado',
    ].includes(rawStatus)
      ? 'conectado'
      : ['qr', 'qrcode', 'scan', 'pairing'].includes(rawStatus)
        ? 'qr'
        : ['starting', 'loading', 'initializing', 'iniciando'].includes(
              rawStatus,
            )
          ? 'iniciando'
          : ['error', 'erro', 'failed'].includes(rawStatus)
            ? 'erro'
            : rawStatus;
    const qrValue =
      json.qrImage ??
      json.qrCode ??
      json.qrcode ??
      json.qr ??
      json.base64 ??
      json.image ??
      json.data;
    const qrText = typeof qrValue === 'string' ? qrValue : '';
    const qrCode = qrText
      ? qrText.startsWith('data:image')
        ? qrText
        : qrText.startsWith('/9j') || qrText.startsWith('iVBOR')
          ? `data:image/png;base64,${qrText}`
          : qrText
      : undefined;
    const pairingValue = json.pairingCode ?? json.pairing_code ?? json.code;
    const pairingCode =
      typeof pairingValue === 'string' && pairingValue.trim()
        ? pairingValue.trim()
        : undefined;
    const connected = json.connected === true || status === 'conectado';
    const hasUsableQr = Boolean(qrCode) && !pairingCode;
    const hasPairing = Boolean(pairingCode) && !connected;
    // Número conectado (devolvido como dígitos puros pelo microserviço).
    const number =
      typeof json.number === 'string' ? json.number.replace(/\D+/g, '') : '';
    const pushName =
      typeof json.pushName === 'string' ? json.pushName.trim() : '';
    return {
      session: String(json.session ?? session),
      status: hasPairing
        ? 'pairing'
        : hasUsableQr && status !== 'conectado'
          ? 'qr'
          : status,
      qrCode: hasPairing ? undefined : qrCode,
      pairingCode: hasPairing ? pairingCode : undefined,
      lastError:
        hasPairing || (hasUsableQr && status !== 'conectado')
          ? undefined
          : traduzirErroWhatsapp(json.lastError ?? json.error),
      connected,
      number,
      pushName,
    };
  }
  async function requestSessionApi(
    pathTemplate,
    method,
    session,
    body = undefined,
    timeoutMs = 9000,
  ): Promise<{
    session: string;
    status: string;
    lastError: string;
    connected?: boolean;
    qrCode?: string;
    pairingCode?: string;
    number?: string;
    pushName?: string;
  }> {
    const url = sessionApiUrl(pathTemplate, session);
    if (!url)
      return {
        session,
        status: 'erro',
        lastError: 'WHATSAPP_API_URL ausente.',
      };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        signal: ctrl.signal,
        headers: body
          ? { 'Content-Type': 'application/json', ...sessionApiHeaders() }
          : sessionApiHeaders(),
        body: body ? JSON.stringify(body) : undefined,
      });
      const txt = await response.text();
      let data: string | Record<string, any> = txt;
      try {
        data = txt ? JSON.parse(txt) : {};
      } catch {
        /* mantém texto */
      }
      if (!response.ok) {
        const j = typeof data === 'object' && data !== null ? data : {};
        // A API responde com uma página 404 genérica quando o token não confere.
        if ([401, 403, 404].includes(response.status) && typeof data === 'string')
          return {
            session,
            status: 'erro',
            lastError:
              'A API do WhatsApp recusou o acesso. Confira se WHATSAPP_API_TOKEN é o mesmo API_TOKEN da API.',
          };
        return {
          session,
          status: 'erro',
          lastError:
            traduzirErroWhatsapp(j.error ?? j.lastError) ||
            `Erro HTTP ${response.status}`,
        };
      }
      return normalizeSessionState(data, session);
    } catch (error) {
      return {
        session,
        status: 'erro',
        lastError: traduzirErroWhatsapp(error),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  async function syncBloqueioChamadas(session, enabled) {
    const url = sessionApiUrl(env.whatsapp.sessionCallsBlockPath, session);
    if (!url) throw new Error('URL da API do WhatsApp não configurada.');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', ...sessionApiHeaders() },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok)
        throw new Error(`A API do WhatsApp retornou HTTP ${response.status}.`);
      const data = await response.json();
      if (
        data?.ok !== true ||
        data.rejectCalls !== enabled ||
        data.session !== session
      ) {
        throw new Error('A API do WhatsApp não confirmou o estado solicitado.');
      }
    } catch (error) {
      throw new Error(
        traduzirErroWhatsapp(error) ||
          'Não foi possível confirmar o bloqueio na API do WhatsApp.',
      );
    } finally {
      clearTimeout(timer);
    }
  }
  async function getDeviceState(session) {
    const state = await requestSessionApi(
      env.whatsapp.sessionStatusPath,
      'GET',
      session,
    );
    if (state.connected || state.qrCode || state.pairingCode) return state;
    const qrState = await requestSessionApi(
      env.whatsapp.sessionQrPath,
      'GET',
      session,
    );
    if (qrState.connected) return qrState;
    if (qrState.qrCode)
      return {
        ...state,
        status: 'qr',
        qrCode: qrState.qrCode,
        lastError: undefined,
      };
    return state;
  }
  function gerarSessao(nome) {
    const semAcento = String(nome)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
    const base =
      semAcento
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 24) || 'dispositivo';
    return `${base}-${Math.random().toString(36).slice(2, 7)}`;
  }
  async function listarDevices(userId) {
    await ensureAutoReplySchema();
    return queryRows(
      'SELECT id, nome, sessao, bloqueio_chamadas AS bloqueioChamadas, resposta_automatica AS respostaAutomatica, principal FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC',
      { userId },
    );
  }
  async function ensureDispositivoPrincipal(userId) {
    const rows = await queryRows(
      'SELECT COUNT(*) AS total FROM whatsapp_devices WHERE user_id = :userId',
      { userId },
    );
    if (Number(rows[0]?.total ?? 0) > 0) return;
    // Gera sessão única por usuário — antes saía "default" para todos, e dois
    // usuários sem dispositivos próprios acabavam compartilhando a mesma sessão
    // no microserviço (cada login mandando pelo aparelho do outro).
    await execute(
      "INSERT INTO whatsapp_devices (user_id, nome, sessao, principal) VALUES (:userId, 'Principal', :sessao, 1)",
      { userId, sessao: gerarSessao(`u${userId}-principal`) },
    );
  }
  async function carregarDevice(userId, id) {
    await ensureAutoReplySchema();
    return queryOne(
      'SELECT id, nome, sessao, bloqueio_chamadas AS bloqueioChamadas, resposta_automatica AS respostaAutomatica, principal FROM whatsapp_devices WHERE id = :id AND user_id = :userId LIMIT 1',
      { id, userId },
    );
  }
  return {
    list: (input) =>
      workflowResult(input, async (reply) => {
        try {
          const userId = input.session.user.id;
          await ensureCobrancasEnviosTable();
          await ensureDispositivoPrincipal(userId);
          const today = appTodayIso();
          const [devices, envios] = await Promise.all([
            listarDevices(userId),
            queryRows(
              `SELECT COALESCE(SUM(ce.status='enviado'),0) AS enviados, COALESCE(SUM(ce.status IN ('erro', 'nao_enviado', 'incerto')),0) AS erros
           FROM cobrancas_envios ce JOIN cobrancas c ON c.id = ce.cobranca_id
          WHERE c.user_id = :userId AND ce.data_envio = :today`,
              { userId, today },
            ),
          ]);
          // Estado já vem com a página: o card abre pronto, sem esperar a API.
          // QR Code e código de pareamento continuam só na consulta do cartão.
          await Promise.all(
            devices.map(async (device) => {
              const state = await requestSessionApi(
                env.whatsapp.sessionStatusPath,
                'GET',
                device.sessao,
                undefined,
                2500,
              );
              device.initialState = {
                status: state.status,
                connected: state.connected === true,
                number: state.number,
                pushName: state.pushName,
                lastError: state.lastError || undefined,
              };
            }),
          );
          const enviados = Number(envios[0]?.enviados ?? 0);
          const erros = Number(envios[0]?.erros ?? 0);
          const stats = {
            total: devices.length,
            mensagensHoje: enviados,
            entrega:
              enviados + erros > 0
                ? Math.round((enviados / (enviados + erros)) * 100)
                : 0,
          };
          reply.render('pages/whatsapp', {
            title: 'WhatsApp',
            subtitle:
              'Gerencie múltiplos dispositivos WhatsApp para envio de mensagens',
            devices,
            stats,
          });
        } catch (error) {
          raiseWorkflowError(error);
        }
      }),
    change: (input) =>
      workflowResult(input, async (reply) => {
        try {
          const userId = input.session.user.id;
          const action = String(input.body.action ?? '');
          const id = Number(input.body.id);
          if (action === 'add_device') {
            // Sistema agora trabalha com apenas 1 conexão por usuário — o "Principal" já é
            // criado automaticamente em ensureDispositivoPrincipal. Bloqueia tentativa de
            // cadastrar dispositivo extra.
            input.flash('error', 'Apenas uma conexão WhatsApp por conta.');
            return reply.redirect('/whatsapp');
          } else if (action === 'delete_device') {
            await execute(
              'DELETE FROM whatsapp_devices WHERE id = :id AND user_id = :userId',
              { id, userId },
            );
            input.flash('success', 'Dispositivo removido.');
          } else if (action === 'toggle_resposta') {
            const device = await carregarDevice(userId, id);
            if (!device) {
              input.flash('error', 'Dispositivo não encontrado.');
              return reply.redirect('/whatsapp');
            }
            // Estado desejado, não inversão: repetir o POST não muda o resultado.
            const enabled = input.body.resposta_automatica === '1';
            await execute(
              'UPDATE whatsapp_devices SET resposta_automatica = :enabled WHERE id = :id AND user_id = :userId',
              { enabled: enabled ? 1 : 0, id, userId },
            );
            input.flash(
              'success',
              enabled
                ? 'Resposta automática ligada: clientes que mandarem "pix" ou "vencimento" recebem a resposta na hora.'
                : 'Resposta automática desligada.',
            );
          } else if (action === 'toggle_bloqueio') {
            try {
              const device = await carregarDevice(userId, id);
              if (!device) throw new Error('Dispositivo não encontrado.');
              // Envia o estado desejado: repetir o POST não deve inverter a opção.
              const enabled = input.body.bloqueio_chamadas === '1';
              await syncBloqueioChamadas(device.sessao, enabled);
              await execute(
                'UPDATE whatsapp_devices SET bloqueio_chamadas = :enabled WHERE id = :id AND user_id = :userId',
                { enabled: enabled ? 1 : 0, id, userId },
              );
              input.flash(
                'success',
                enabled
                  ? 'Bloqueio de chamadas ativado e confirmado pela API.'
                  : 'Bloqueio de chamadas desativado e confirmado pela API.',
              );
            } catch (error) {
              input.flash(
                'error',
                `Não foi possível confirmar a alteração do bloqueio de chamadas. ${traduzirErroWhatsapp(error)}`,
              );
            }
          }
          return reply.redirect('/whatsapp');
        } catch (error) {
          raiseWorkflowError(error);
        }
      }),
    status: (input) =>
      workflowResult(input, async (reply) => {
        try {
          const userId = input.session.user.id;
          const id = Number(input.query.device);
          const device = id
            ? await carregarDevice(userId, id)
            : (await listarDevices(userId))[0];
          if (!device)
            return reply.json({ status: 'desconectado', connected: false });
          const state = await getDeviceState(device.sessao);
          return reply.json({ ...state, deviceId: device.id });
        } catch (error) {
          raiseWorkflowError(error);
        }
      }),
    device: (input) =>
      workflowResult(input, async (reply) => {
        try {
          const userId = input.session.user.id;
          const device = await carregarDevice(userId, Number(input.params.id));
          if (!device)
            return reply.status(404).json({
              status: 'erro',
              lastError: 'Dispositivo não encontrado.',
            });
          const op = String(input.params.op);
          if (op === 'connect') {
            await requestSessionApi(
              env.whatsapp.sessionStartPath,
              'POST',
              device.sessao,
            );
            try {
              await syncBloqueioChamadas(
                device.sessao,
                Boolean(device.bloqueioChamadas),
              );
            } catch (error) {
              return reply.status(502).json({
                status: 'erro',
                lastError: `Não foi possível confirmar o bloqueio de chamadas: ${traduzirErroWhatsapp(error)}`,
              });
            }
            return reply.json(await getDeviceState(device.sessao));
          }
          if (op === 'pair') {
            // Conexão por código de 8 dígitos, digitado no próprio celular.
            const number = String(input.body?.number ?? '').replace(/\D/g, '');
            if (number.length < 10 || number.length > 13)
              return reply.status(400).json({
                status: 'erro',
                lastError: 'Informe o número do WhatsApp com DDD.',
              });
            const state = await requestSessionApi(
              env.whatsapp.sessionPairPath,
              'POST',
              device.sessao,
              { number },
              30000,
            );
            if (state.status === 'erro')
              return reply.status(502).json(state);
            try {
              await syncBloqueioChamadas(
                device.sessao,
                Boolean(device.bloqueioChamadas),
              );
            } catch {
              /* O bloqueio é reaplicado na próxima conexão. */
            }
            return reply.json(
              state.pairingCode ? state : await getDeviceState(device.sessao),
            );
          }
          if (op === 'disconnect') {
            // Logout (não restart): manda o WhatsApp desvincular o aparelho da lista de
            // "Aparelhos vinculados" no celular E apaga as credenciais locais. Antes
            // chamava restart, que só fechava o socket — o celular continuava mostrando
            // a sessão como ativa e na próxima conexão reusava sem QR.
            await requestSessionApi(
              env.whatsapp.sessionLogoutPath,
              'POST',
              device.sessao,
            );
            return reply.json({ status: 'desconectado', connected: false });
          }
          return reply
            .status(400)
            .json({ status: 'erro', lastError: 'Operação inválida.' });
        } catch (error) {
          raiseWorkflowError(error);
        }
      }),
  };
}
