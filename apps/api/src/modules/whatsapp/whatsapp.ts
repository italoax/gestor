export interface WhatsappResult {
  ok: boolean;
  error?: string;
  status?: number;
  response?: string | Record<string, any> | null;
  messageId?: string;
  retrySafe?: boolean;
  confirmed?: boolean;
  delivered?: boolean;
  session?: string;
  pending?: boolean;
}

import { env } from '../../core/config/env.ts';
import { revealIptvPassword } from '../../core/security/storedSecrets.ts';
import { normalizeBrazilPhone } from '../../../../../shared/phone.ts';
import { formatMoney } from '../../../../../shared/format.ts';
import { registerWhatsappMessageDelivery } from './messageDeliveryStatus.ts';
import {
  tokenDoCliente,
  urlPagamentoDoCliente,
} from '../clients/linkCliente.ts';
import { caminhoPagamento } from '../payments/linkPagamentoUrl.ts';
import {
  messageVariableName,
  normalizeMessageVariables,
} from '../../../../../shared/messageVariables.ts';
function replaceSession(path, sessao) {
  const session = encodeURIComponent(
    sessao || env.whatsapp.sessionNameDefault || 'default',
  );
  // Aceita variações comuns digitadas no painel: {session}, \\{session\\}, :session e [session].
  return path
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\{\s*session\s*\}/gi, session)
    .replace(/:session\b/gi, session)
    .replace(/\[\s*session\s*\]/gi, session);
}
function traduzirErroWhatsapp(error) {
  const message = String(
    error instanceof Error ? error.message : (error ?? ''),
  ).trim();
  if (!message) return '';
  if (
    /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network/i.test(
      message,
    )
  ) {
    return 'Não foi possível conectar à API do WhatsApp.';
  }
  if (/unauthorized|forbidden|invalid token|token/i.test(message)) {
    return 'Token da API do WhatsApp inválido ou ausente.';
  }
  if (/not found|Cannot GET|Cannot POST/i.test(message)) {
    return 'Endpoint da API do WhatsApp não encontrado.';
  }
  if (/QR refs attempts ended/i.test(message)) {
    return 'O QR Code expirou. Gere um novo QR Code e tente novamente.';
  }
  return message;
}
// Timeout do fetch pro microserviço WhatsApp. 30s cobre o caso normal (resolveJid
// + composing 800-3500ms + send), e aborta cedo se o serviço travou — antes,
// um fetch sem timeout pendurava a request do painel até o WhatsApp responder
// (podia ser 60s+), travando o agendador e o submit do formulário.
const WHATSAPP_FETCH_TIMEOUT_MS = 30000;
const UNCONFIRMED_MESSAGE =
  'O WhatsApp não confirmou o envio. Confira a conversa antes de reenviar; a mensagem ainda pode chegar.';

// Envio aceito e entrega são estados diferentes. ACK 2 significa que o servidor
// recebeu a mensagem; 3 confirma entrega, 4 leitura e 5 reprodução.
export function confirmarResultadoEnvio(
  result: WhatsappResult,
): WhatsappResult {
  if (!result.ok && result.retrySafe === true)
    return { ...result, confirmed: false, pending: false };
  const data =
    typeof result.response === 'object' && result.response !== null
      ? result.response
      : {};
  const messageId = [
    result.messageId,
    data.messageId,
    data.key?.id,
    data.response?.key?.id,
    data.messages?.[0]?.id,
  ].find((id) => typeof id === 'string' && id.trim().length > 0);
  const state = String(data.status ?? '').toLowerCase();
  const queued =
    result.status === 202 ||
    data.queued === true ||
    data.pending === true ||
    data.confirmed === false ||
    ['queued', 'pending', 'processing', 'accepted'].includes(state);
  const acknowledgement = data.response?.status ?? data.status;
  const acknowledgementState = String(acknowledgement ?? '')
    .trim()
    .toLowerCase();
  const acknowledgementNumber = Number(acknowledgement);
  const deliveryState = String(
    data.deliveryStatus ??
      data.delivery_state ??
      data.response?.deliveryStatus ??
      '',
  ).toLowerCase();
  const delivered =
    data.delivered === true ||
    data.deliveryConfirmed === true ||
    [3, 4, 5].includes(acknowledgementNumber) ||
    [
      'delivered',
      'delivery_ack',
      'delivery-ack',
      'read',
      'read_ack',
      'played',
      'play_ack',
    ].includes(acknowledgementState) ||
    ['delivered', 'delivery_ack', 'delivery-ack', 'read', 'played'].includes(
      deliveryState,
    );
  const accepted =
    data.confirmed === true ||
    delivered ||
    [2, 3, 4, 5].includes(acknowledgementNumber);
  if (
    result.ok &&
    messageId &&
    !queued &&
    !data.error &&
    !data.lastError &&
    accepted
  )
    return {
      ...result,
      messageId: messageId.trim(),
      confirmed: true,
      delivered,
      pending: false,
    };
  return {
    ...result,
    ok: false,
    messageId,
    confirmed: false,
    delivered: false,
    pending: true,
    retrySafe: false,
    error: UNCONFIRMED_MESSAGE,
  };
}
// A API do WhatsApp só devolve estes códigos antes de entregar a mensagem ao
// WhatsApp, então repetir não duplica o envio. 429, 502 e 503 também podem vir
// do proxy da hospedagem; só valem quando o corpo é a resposta JSON da API.
function envioRecusadoAntesDeSair(
  status: number,
  json: Record<string, any>,
  error: string,
) {
  if ([400, 401, 403, 404, 409, 413, 422].includes(status)) return true;
  if ([429, 502, 503].includes(status)) return json.ok === false;
  // Versões anteriores da API respondiam 500 para sessão desconectada.
  return status === 500 && error.startsWith('WhatsApp não conectado.');
}
async function jsonRequest(
  url,
  payload,
  method = 'POST',
  headers: Record<string, any> = {},
  timeoutMs = WHATSAPP_FETCH_TIMEOUT_MS,
  requireConfirmation = false,
): Promise<WhatsappResult> {
  const finish = (result: WhatsappResult) =>
    requireConfirmation ? confirmarResultadoEnvio(result) : result;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: method === 'GET' ? undefined : JSON.stringify(payload ?? {}),
      signal: controller.signal,
    });
    const text = await response.text();
    let data: string | Record<string, any> | null = text;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* keep text */
    }
    if (
      !response.ok ||
      (typeof data === 'object' && data !== null && data.ok === false)
    ) {
      const json = typeof data === 'object' && data !== null ? data : {};
      const error =
        traduzirErroWhatsapp(json.error ?? json.lastError) ||
        `Erro HTTP ${response.status}`;
      return finish({
        ok: false,
        status: response.status,
        response: data,
        error,
        retrySafe: envioRecusadoAntesDeSair(response.status, json, error),
      });
    }
    const json = typeof data === 'object' && data !== null ? data : null;
    const messages = Array.isArray(json?.messages) ? json.messages : [];
    const rawId = json?.messageId ?? messages[0]?.id ?? json?.key?.id;
    const messageId = typeof rawId === 'string' ? rawId : '';
    return finish({
      ok: true,
      status: response.status,
      response: data,
      messageId,
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    // Somente falhas ao abrir a conexão garantem que o POST não foi enviado.
    // Timeout de resposta e conexão interrompida podem esconder um envio aceito.
    const code =
      error instanceof Error
        ? String((error.cause as { code?: string } | undefined)?.code ?? '')
        : '';
    return finish({
      ok: false,
      retrySafe: [
        'ECONNREFUSED',
        'ENOTFOUND',
        'EAI_AGAIN',
        'UND_ERR_CONNECT_TIMEOUT',
      ].includes(code),
      error: aborted
        ? `Timeout: a API do WhatsApp não respondeu em ${timeoutMs / 1000}s.`
        : traduzirErroWhatsapp(error),
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
export function normalizarTelefone(telefone) {
  return normalizeBrazilPhone(telefone, env.whatsapp.defaultCountry);
}
export function montarMensagem(template, cliente) {
  // Vencimento: aceita Date OU string ISO ("YYYY-MM-DD" do MySQL DATE).
  // Sempre devolve "DD/MM/YYYY" — antes saía "2026-06-19" no template quando
  // o banco entregava string crua (depois do dateStrings: true).
  let vencimento = '';
  if (cliente.vencimento instanceof Date) {
    vencimento = cliente.vencimento.toLocaleDateString('pt-BR', {
      timeZone: 'UTC',
    });
  } else if (cliente.vencimento) {
    const raw = String(cliente.vencimento).trim();
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    vencimento = iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : raw;
  }
  const valor = formatMoney(cliente.valor);
  const horaSp = Number(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
  );
  const saudacao =
    horaSp < 12 ? 'Bom dia' : horaSp < 18 ? 'Boa tarde' : 'Boa noite';
  const nomeCompleto = String(cliente.nome ?? '').trim();
  // Link de pagamento: monta a URL pública /pagar/<token> quando o cliente já
  // tem token gerado. Sem token, devolve string vazia (template fica sem o link
  // em vez de mostrar "{link_pagamento}" cru). O token é setado quando o user
  // clica em "Copiar link de pagamento" pela primeira vez, ou pode ser gerado
  // antecipadamente no cadastro se quiser.
  const pagamentoToken = String(
    cliente.pagamentoToken ?? cliente.pagamento_token ?? '',
  );
  const linkPagamento = String(
    cliente.linkPagamentoCurto ||
      (pagamentoToken
        ? `${env.appUrl.replace(/\/$/, '')}${caminhoPagamento(pagamentoToken)}`
        : ''),
  );
  // Chave PIX estatica do dono do gestor. Os call sites enriquecem o cliente
  // com pixChave/pixNome/pixTipo (config do user). {pix} devolve a chave crua,
  // que o WhatsApp deixa o cliente copiar com toque longo. {pix_bloco} monta um
  // bloco pronto (Nome + tipo + chave em linha isolada) pra facilitar.
  const c = cliente;
  const pixChave = String(c.pixChave ?? c.pix_chave ?? '').trim();
  const pixNome = String(c.pixNome ?? c.pix_nome ?? '').trim();
  const pixTipo = String(c.pixTipo ?? c.pix_tipo ?? '').trim();
  let pixBloco = '';
  if (pixChave) {
    const linhas = [];
    if (pixNome) linhas.push(`*${pixNome}*`);
    linhas.push(`${pixTipo ? pixTipo + ': ' : ''}${pixChave}`);
    pixBloco = linhas.join('\n');
  }
  const acessos = Array.isArray(c.acessosCobranca) ? c.acessosCobranca : [];
  const dataAcesso = (value) => {
    if (value instanceof Date)
      return value.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    const raw = String(value ?? '');
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : raw;
  };
  const tags = {
    resumo_acessos: String(c.resumo_acessos ?? ''),
    vencimento_1: dataAcesso(acessos[0]?.vencimento ?? cliente.vencimento),
    vencimento_2: dataAcesso(acessos[1]?.vencimento),
    nome: nomeCompleto,
    primeiro_nome: nomeCompleto.split(/\s+/)[0] ?? '',
    saudacao,
    senha: revealIptvPassword(cliente.senha, cliente.user_id ?? cliente.userId),
    vencimento,
    hora_vencimento: String(cliente.horaVencimento || cliente.hora_vencimento || '23:59').slice(0, 5),
    valor,
    plano: String(cliente.plano ?? ''),
    usuario: String(cliente.user ?? ''),
    servidor: String(cliente.servidor ?? ''),
    link_cliente: linkPagamento,
    pix: pixChave,
    pix_bloco: pixBloco,
    cobranca_pix: '', // O envio trata este marcador como cobrança, não como texto.
    // Campos legados: não são oferecidos em novos modelos.
    telefone: String(cliente.telefone ?? ''),
    pix_nome: pixNome,
    pix_tipo: pixTipo,
  };
  return template
    .replace(/\{([^}]+)\}/g, (_, key) => {
      const normalizedKey = messageVariableName(key);
      return Object.hasOwn(tags, normalizedKey) ? tags[normalizedKey] : '';
    })
    .replace(/\r\n/g, '\n');
}
export function resolverUrlMidia(caminho) {
  const trimmed = caminho.trim();
  if (!trimmed) return '';
  // http(s) E data: já são absolutas — passam direto. O prefixo de APP_URL só
  // vale pra caminho relativo de upload (ex.: "/uploads/x.jpg"). Sem tratar o
  // data: aqui, um Status agendado (imagem/vídeo) virava "https://app/data:..."
  // — o microserviço não conseguia buscar a mídia e o status nunca publicava.
  if (/^(https?:|data:)/i.test(trimmed)) return trimmed;
  return `${env.appUrl.replace(/\/$/, '')}/${trimmed.replace(/^\//, '')}`;
}
function sessionUrl(pathTemplate, sessao) {
  if (!env.whatsapp.sessionApiUrl) return '';
  const path = replaceSession(pathTemplate, sessao);
  return `${env.whatsapp.sessionApiUrl}${path.startsWith('/') ? path : `/${path}`}`;
}
function sessionHeaders(token) {
  const resolvedToken = (token ?? env.whatsapp.sessionApiToken).trim();
  return resolvedToken
    ? { Authorization: `Bearer ${resolvedToken}`, token: resolvedToken }
    : {};
}
export async function enviarTexto(sessao, telefone, mensagem, token) {
  const to = normalizarTelefone(telefone);
  const url = sessionUrl(
    env.whatsapp.sessionSendTextPath,
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url)
    return { ok: false, retrySafe: true, error: 'WHATSAPP_API_URL ausente.' };
  return jsonRequest(
    url,
    {
      session: sessao || env.whatsapp.sessionNameDefault,
      number: to,
      body: mensagem,
    },
    'POST',
    sessionHeaders(token),
    WHATSAPP_FETCH_TIMEOUT_MS,
    true,
  );
}
export async function enviarMidia(
  sessao,
  telefone,
  urlMidia,
  tipo,
  caption = '',
  token,
) {
  const to = normalizarTelefone(telefone);
  const urlPublica = resolverUrlMidia(urlMidia);
  const url = sessionUrl(
    env.whatsapp.sessionSendMediaPath,
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url)
    return { ok: false, retrySafe: true, error: 'WHATSAPP_API_URL ausente.' };
  return jsonRequest(
    url,
    {
      session: sessao || env.whatsapp.sessionNameDefault,
      number: to,
      mediaUrl: urlPublica,
      caption,
      type: tipo,
    },
    'POST',
    sessionHeaders(token),
    WHATSAPP_FETCH_TIMEOUT_MS,
    true,
  );
}
export async function enviarCobrancaPix(sessao, telefone, payload, token) {
  const url = sessionUrl(
    env.whatsapp.sessionSendPixPath ?? '/api/messages/send/pix',
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url)
    return { ok: false, retrySafe: true, error: 'WHATSAPP_API_URL ausente.' };
  return jsonRequest(
    url,
    {
      session: sessao || env.whatsapp.sessionNameDefault,
      number: normalizarTelefone(telefone),
      amount: payload.amount,
      body: payload.body,
      pix: payload.pix,
    },
    'POST',
    sessionHeaders(token),
    WHATSAPP_FETCH_TIMEOUT_MS,
    true,
  );
}
export async function enviarAudio(sessao, telefone, urlAudio, token) {
  const to = normalizarTelefone(telefone);
  const urlPublica = resolverUrlMidia(urlAudio);
  const url = sessionUrl(
    env.whatsapp.sessionSendAudioPath,
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url)
    return { ok: false, retrySafe: true, error: 'WHATSAPP_API_URL ausente.' };
  return jsonRequest(
    url,
    {
      session: sessao || env.whatsapp.sessionNameDefault,
      number: to,
      mediaUrl: urlPublica,
    },
    'POST',
    sessionHeaders(token),
    WHATSAPP_FETCH_TIMEOUT_MS,
    true,
  );
}
// Publica um Status (story) do WhatsApp via microserviço Baileys.
// O endpoint /api/status/send aceita texto com cor de fundo OU mídia (imagem/vídeo).
export async function postarStatus(sessao, payload, token?: string) {
  const url = sessionUrl(
    '/api/status/send',
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url)
    return { ok: false, retrySafe: true, error: 'WHATSAPP_API_URL ausente.' };
  const body: Record<string, any> = {
    session: sessao || env.whatsapp.sessionNameDefault,
    type: payload.type,
  };
  if (payload.type === 'text') {
    body.text = String(payload.text ?? '').trim();
    if (payload.backgroundColor) body.backgroundColor = payload.backgroundColor;
    if (payload.font != null) body.font = payload.font;
  } else {
    body.mediaUrl = resolverUrlMidia(String(payload.mediaUrl ?? ''));
    if (payload.caption) body.caption = payload.caption;
  }
  for (let attempt = 0; ; attempt++) {
    const result = await jsonRequest(
      url,
      body,
      'POST',
      sessionHeaders(token),
      180000,
    );
    if (result.ok || attempt >= 3 || !erroDeConexaoTransiente(result))
      return result;
    await sleep(6000);
  }
}
export async function apagarStatus(sessao, messageId, context, token?: string) {
  const url = sessionUrl('/api/status/delete', sessao);
  if (!url) return { ok: false, error: 'WHATSAPP_API_URL ausente.' };
  const result = await jsonRequest(
    url,
    { ...context, session: sessao, messageId },
    'POST',
    sessionHeaders(token),
    180000,
  );
  if (
    result.ok &&
    (typeof result.response !== 'object' || !result.response?.confirmed)
  )
    return {
      ok: false,
      error: 'O WhatsApp não confirmou a exclusão do status.',
    };
  return result;
}
export async function enviarMensagemModelo(
  sessao,
  cliente,
  modelo,
  token,
  pix,
  options: { connection?: any } = {},
): Promise<WhatsappResult> {
  const sessaoFinal = sessao || env.whatsapp.sessionNameDefault;
  const enviarRastreado = async (send: Promise<WhatsappResult>) => {
    const result = { ...(await send), session: sessaoFinal };
    if (result.messageId)
      await registerWhatsappMessageDelivery(result, cliente).catch((error) =>
        console.error('[WhatsApp] Falha ao registrar status de entrega.', error),
      );
    return result;
  };
  // Enriquece o cliente com a config PIX do user (se passada) pra a tag {pix}
  // e derivadas funcionarem. Nao muta o objeto original.
  const clienteFinal = { ...cliente, ...pix };
  const mensagem = normalizeMessageVariables(modelo.mensagem);
  const cobrarPix = mensagem.includes('{cobranca_pix}');
  if (cobrarPix) {
    if (String(modelo.mediaPath ?? '').trim())
      return {
        ok: false,
        retrySafe: true,
        error: 'Use a cobrança Pix em um modelo sem anexo.',
      };
    const chave = String(
      clienteFinal.pixChave ?? clienteFinal.pix_chave ?? '',
    ).trim();
    const nome = String(
      clienteFinal.pixNome ?? clienteFinal.pix_nome ?? '',
    ).trim();
    const tipo = String(
      clienteFinal.pixTipo ?? clienteFinal.pix_tipo ?? '',
    ).trim();
    if (!chave || !nome || !tipo)
      return {
        ok: false,
        retrySafe: true,
        error:
          'Cadastre chave, nome do titular e tipo do Pix em Minha Conta para enviar a cobrança.',
      };
    if (
      !/^\d{1,10}(\.\d{1,2})?$/.test(String(cliente.valor ?? '')) ||
      Number(cliente.valor) <= 0
    )
      return {
        ok: false,
        retrySafe: true,
        error:
          'Informe um valor maior que zero com até duas casas decimais para a cobrança Pix.',
      };
  }
  if (
    mensagem.includes('{link_cliente}') &&
    Number.isSafeInteger(Number(cliente.id)) &&
    Number(cliente.id) > 0
  ) {
    const url = await urlPagamentoDoCliente(
      Number(cliente.id),
      options.connection,
    );
    if (!url)
      return {
        ok: false,
        retrySafe: true,
        error: 'Não foi possível gerar o link do cliente.',
      };
    clienteFinal.linkPagamentoCurto = url;
  }
  if (
    mensagem.includes('{link_cliente}') &&
    !clienteFinal.pagamentoToken &&
    !clienteFinal.pagamento_token
  ) {
    const id = Number(cliente.id);
    const pagamentoToken =
      Number.isSafeInteger(id) && id > 0
        ? await tokenDoCliente(id, options.connection)
        : null;
    if (!pagamentoToken)
      return {
        ok: false,
        retrySafe: true,
        error: 'Não foi possível gerar o link de renovação deste cliente.',
      };
    clienteFinal.pagamentoToken = pagamentoToken;
  }
  const texto = montarMensagem(mensagem, clienteFinal);
  const telefone = String(cliente.telefone ?? '');
  const mediaPath = String(modelo.mediaPath ?? '').trim();
  const mediaTipo = String(modelo.mediaTipo ?? '')
    .trim()
    .toLowerCase();
  if (cobrarPix)
    return enviarRastreado(enviarCobrancaPix(
      sessaoFinal,
      telefone,
      {
        amount: String(cliente.valor),
        body: texto.trim() || 'Você recebeu uma solicitação de pagamento.',
        pix: {
          key: clienteFinal.pixChave ?? clienteFinal.pix_chave,
          merchantName: clienteFinal.pixNome ?? clienteFinal.pix_nome,
          keyType: clienteFinal.pixTipo ?? clienteFinal.pix_tipo,
        },
      },
      token,
    ));
  if (mediaPath) {
    if (mediaTipo === 'audio') {
      const audio = await enviarRastreado(
        enviarAudio(sessaoFinal, telefone, mediaPath, token),
      );
      if (!audio.ok || !texto.trim()) return audio;
      // O endpoint de áudio não aceita legenda; o texto segue em outro envio.
      const mensagemTexto = await enviarRastreado(
        enviarTexto(sessaoFinal, telefone, texto, token),
      );
      if (mensagemTexto.ok) return mensagemTexto;
      // O áudio já saiu. Repetir o modelo inteiro duplicaria parte do envio.
      return {
        ...mensagemTexto,
        ok: false,
        confirmed: false,
        pending: true,
        retrySafe: false,
        error:
          'O áudio foi enviado, mas o texto não teve envio confirmado. Confira a conversa antes de reenviar.',
      };
    }
    return enviarRastreado(enviarMidia(
      sessaoFinal,
      telefone,
      mediaPath,
      mediaTipo || 'image',
      texto,
      token,
    ));
  }
  return enviarRastreado(enviarTexto(sessaoFinal, telefone, texto, token));
}
// Erros transientes do microserviço Baileys: tipicamente acontecem nos primeiros
// segundos após uma reconexão, enquanto o socket ainda está estabilizando.
// A mensagem seguinte costuma passar — então retry vale a pena.
function erroDeConexaoTransiente(result: WhatsappResult) {
  // Só repetir quando sabemos que a API ainda não aceitou a mensagem.
  // 503: sessão reconectando ou API reiniciando; 429: fila de envio cheia.
  return (
    result.retrySafe === true &&
    ([429, 500, 503].includes(result.status ?? 0) ||
      (result.status === undefined &&
        result.error === 'Não foi possível conectar à API do WhatsApp.'))
  );
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Envia mensagem com retry automático em erros de conexão transientes.
 * Faz até 3 tentativas adicionais (4 totais) com 6s entre cada (~24s total).
 * Combinado com o requireConnectedSocket do microserviço (que ja espera 10s
 * por chamada), cobre janelas de reconexao de ate ~50s sem o usuario perceber.
 * Erros definitivos (telefone inválido, token errado, etc.) não fazem retry.
 */
export async function enviarMensagemModeloComRetry(
  sessao,
  cliente,
  modelo,
  token,
  maxTentativas = 4,
  pix,
): Promise<WhatsappResult> {
  let ultimoResult: WhatsappResult = {
    ok: false,
    error: 'Nenhuma tentativa executada.',
  };
  for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
    const result = await enviarMensagemModelo(
      sessao,
      cliente,
      modelo,
      token,
      pix,
    );
    if (result.ok) return result;
    ultimoResult = result;
    if (!erroDeConexaoTransiente(result)) return result;
    if (tentativa < maxTentativas) await sleep(6000);
  }
  return ultimoResult;
}
// Checa se a sessão está conectada antes de iniciar um disparo em lote.
// Retorna { connected, error }. Em caso de URL ausente,
// assume conectado pra não bloquear (o envio em si reporta erro se falhar).
// Usa env.whatsapp.sessionStatusPath (default "/session/status/{session}") —
// mesmo endpoint que o topbar polleia.
// Clientes que recebem o Pix só em texto na API do WhatsApp (o botão de copiar
// não chegava ao aparelho deles). Usado pela tela de admin "Pix em texto".
export async function listarPixTexto(sessao): Promise<string[]> {
  const url = sessionUrl('/session/pix-text/{session}', sessao);
  if (!url) throw new Error('WHATSAPP_API_URL ausente.');
  const result = await jsonRequest(url, undefined, 'GET', sessionHeaders(undefined), 10000);
  // 404: a API publicada ainda é de antes desta função.
  if (result.status === 404)
    throw new Error('a API do WhatsApp publicada ainda não tem esta função. Publique a versão nova do sendwpp.');
  if (!result.ok) throw new Error(result.error || 'A API do WhatsApp não respondeu.');
  const numbers = (result.response as Record<string, any> | null)?.numbers;
  return Array.isArray(numbers) ? numbers.map(String) : [];
}
export async function adicionarPixTexto(sessao, numero: string) {
  const url = sessionUrl('/session/pix-text/{session}/add', sessao);
  if (!url) return { ok: false, error: 'WHATSAPP_API_URL ausente.' };
  const result = await jsonRequest(url, { number: numero }, 'POST', sessionHeaders(undefined), 10000);
  if (result.status === 404)
    return { ...result, error: 'a API do WhatsApp publicada ainda não tem esta função. Publique a versão nova do sendwpp' };
  return result;
}
export async function removerPixTexto(sessao, jid: string) {
  const url = sessionUrl('/session/pix-text/{session}/remove', sessao);
  if (!url) return { ok: false, error: 'WHATSAPP_API_URL ausente.' };
  return jsonRequest(url, { jid }, 'POST', sessionHeaders(undefined), 10000);
}
export async function verificarConexaoSessao(sessao, token?: string) {
  const url = sessionUrl(
    env.whatsapp.sessionStatusPath,
    sessao || env.whatsapp.sessionNameDefault,
  );
  if (!url) return { connected: true };
  const result = await jsonRequest(
    url,
    undefined,
    'GET',
    sessionHeaders(token),
  );
  // Em qualquer falha de rede/HTTP, NÃO bloqueia o disparo — só o envio reporta
  // a falha. Assim 404 do endpoint não vira "WhatsApp desconectado" falso.
  if (!result.ok) return { connected: true };
  const data = result.response;
  if (!data || typeof data !== 'object') return { connected: true };
  const status = String((data.status || data.state) ?? '')
    .trim()
    .toLowerCase();
  const connected =
    [
      'conectado',
      'connected',
      'open',
      'islogged',
      'authenticated',
      'ready',
    ].includes(status) || data.connected === true;
  return {
    connected,
    // A sessão está a caminho de conectar; vale esperar em vez de desistir.
    reconnecting: ['iniciando', 'reconectando', 'pairing'].includes(status),
    error: connected
      ? undefined
      : 'WhatsApp desconectado. Reconecte antes de disparar.',
  };
}

// A API do WhatsApp também é encerrada pela hospedagem quando fica ociosa. A
// primeira consulta a acorda, e a sessão salva leva alguns segundos para
// reconectar: espera esse tempo antes de enviar, para não contar falhas falsas.
export async function aguardarSessaoConectada(
  sessao,
  token?: string,
  limiteMs = 60000,
) {
  const inicio = Date.now();
  for (;;) {
    const conexao = await verificarConexaoSessao(sessao, token);
    if (
      conexao.connected ||
      !conexao.reconnecting ||
      Date.now() - inicio >= limiteMs
    )
      return conexao;
    await sleep(3000);
  }
}
