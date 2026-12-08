// Peças compartilhadas pelas ações do cadastro de clientes (clientMutations.ts).
// As dependências são injetadas; importar este módulo não abre banco ou serviços.
import type { MessageAttachmentFile } from '../whatsapp/messageAttachment.ts';

type Query = (sql: string, params?: Record<string, unknown>) => Promise<any>;
export type SendMessage = (...args: any[]) => Promise<any>;

export interface ClientMutationDeps {
  crypto: { randomBytes(size: number): Buffer };
  execute: Query;
  queryOne: Query;
  queryRows: Query;
  withTransaction: <T>(run: (connection: any) => Promise<T>) => Promise<T>;
  appNowSql: () => string;
  appTodayIso: () => string;
  boolField: (value: unknown) => number;
  normalizeDateInput: (value: unknown) => string;
  toNullableString: (value: unknown) => string | null;
  toNumber: (value: unknown, fallback?: number) => number;
  enviarMensagemModelo: SendMessage;
  getPixConfig: (userId: number, connection?: any) => Promise<any>;
  CreditosError: new (message?: string) => Error;
  consumoRenovacao: (telas: number, periodos: number, creditosPorPeriodo?: number) => number;
  debitarCreditos: (connection: any, userId: number, servidor: string, consumo: number) => Promise<any>;
  verificarCreditosServidor: (...args: any[]) => Promise<unknown>;
  lerPlanoAdicional: (value: unknown) => any;
  renovarPlanosDoCliente: (userId: number, clienteId: number, options: any) => Promise<any>;
  validarPlanoAdicional: (body: any, userId: number, anterior: unknown) => Promise<any>;
  recordClientActivity?: (event: any, connection?: any) => Promise<unknown>;
  runClientOperation?: (
    userId: number,
    body: any,
    run: (sendMessage: SendMessage) => Promise<ClientMutationResult>,
    file?: MessageAttachmentFile,
  ) => Promise<ClientMutationResult>;
}

export interface ClientMutationResult {
  redirect: string;
  notices: { type: string; message: string }[];
}

// O que cada ação recebe sobre o pedido em andamento.
export interface ClientActionContext {
  userId: number;
  body: Record<string, any>;
  action: string;
  id: number;
  sendMessage: SendMessage;
  file?: MessageAttachmentFile;
  notices: ClientMutationResult['notices'];
  flash: (type: string, message: string) => void;
  redirect: (path: string) => ClientMutationResult;
}

export type ClientMutationHelpers = ReturnType<typeof createClientMutationHelpers>;

export function createClientMutationHelpers({
  execute,
  queryOne,
  queryRows,
  getPixConfig,
  CreditosError,
  enviarMensagemModelo,
}: ClientMutationDeps) {
  function normalizePhoneInput(prefixValue, phoneValue) {
    const prefixDigits =
      String(prefixValue || '+55').replace(/\D+/g, '') || '55';
    let phoneText = String(phoneValue ?? '').trim();
    let phoneDigits = phoneText.replace(/\D+/g, '');
    if (!phoneDigits) return '';
    if (
      phoneDigits.startsWith(prefixDigits) &&
      (prefixDigits === '55'
        ? phoneDigits.length > 11
        : phoneDigits.length > prefixDigits.length)
    ) {
      phoneDigits = phoneDigits.slice(prefixDigits.length);
      phoneText = phoneDigits;
    }
    return `+${prefixDigits} ${phoneText}`.trim();
  }
  // Sessão do WhatsApp para envio = a do dispositivo principal cadastrado
  // (a mesma que o painel conecta/mostra como "Conectado"). Evita usar o nome
  // do servidor do cliente como sessão, que causava "WhatsApp não conectado".
  async function sessaoWhatsappPrincipal(userId, connection?) {
    const read = connection
      ? async (sql, params) => (await connection.query(sql, params))[0]
      : queryRows;
    const rows = await read(
      'SELECT sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
      { userId },
    );
    return rows[0]?.sessao ?? '';
  }
  // Encontra o servidor de catálogo correspondente ao nome salvo no cliente.
  // Se o nome exato não bate (catálogo foi renomeado depois — ex.: cliente tem
  // "UNITV" mas o catálogo agora é "UNITV 30 DIAS"), tenta prefix match desde que
  // ele resulte em um ÚNICO resultado — sem ambiguidade.
  async function resolverServidorDoCliente(userId, nome) {
    const direto = await queryOne(
      'SELECT id, nome, valor_cred AS valorCred, sessao, url_renovacao AS urlRenovacao FROM servidores WHERE user_id = :userId AND nome = :nome LIMIT 1',
      { userId, nome },
    );
    if (direto) return direto;
    const candidatos = await queryRows(
      'SELECT id, nome, valor_cred AS valorCred, sessao, url_renovacao AS urlRenovacao FROM servidores WHERE user_id = :userId AND nome LIKE :prefix LIMIT 2',
      { userId, prefix: `${nome}%` },
    );
    return candidatos.length === 1 ? candidatos[0] : null;
  }
  async function registrarTransacaoCliente(p, conn) {
    const lucro = Number((p.valorVenda - p.custo).toFixed(2));
    const sql = `INSERT INTO transacoes (user_id, data, forma_pagamento, cliente_id, cliente_nome, descricao, plano,
         servidor, telas, creditos, custo, valor_venda, lucro)
     VALUES (:userId, :data, :formaPagamento, :clienteId, :clienteNome, :descricao, :plano,
         :servidor, :telas, :creditos, :custo, :valorVenda, :lucro)`;
    const params = { ...p, lucro };
    if (conn) await conn.execute(sql, params);
    else await execute(sql, params);
  }

  function mensagemDaRenovacao(body) {
    // O campo explícito prevalece sobre modelos antigos enviados pelo formulário.
    if (body.enviar_mensagem_renovacao === '0') return 0;
    const id = Number(body.mensagem_pagamento_id);
    if (body.enviar_mensagem_renovacao === '1' || id) {
      if (!Number.isSafeInteger(id) || id <= 0)
        throw new CreditosError(
          'Selecione a mensagem do WhatsApp antes de renovar.',
        );
      return id;
    }
    return 0;
  }

  async function confirmarMensagemRenovacao(
    userId,
    cliente,
    mensagemId,
    connection,
    sendMessage = enviarMensagemModelo,
  ) {
    try {
      const [mensagens, sessao, pix] = await Promise.all([
        connection.query(
          'SELECT id, titulo, mensagem, media_tipo AS mediaTipo, media_path AS mediaPath FROM mensagens WHERE id = :mensagemId AND user_id = :userId LIMIT 1',
          { mensagemId, userId },
        ),
        sessaoWhatsappPrincipal(userId, connection),
        getPixConfig(userId, connection),
      ]);
      const mensagem = mensagens[0][0];
      if (!mensagem)
        throw new CreditosError(
          'Renovação não salva: a mensagem escolhida não foi encontrada.',
        );
      if (!sessao)
        throw new CreditosError(
          'Renovação não salva: cadastre um dispositivo em WhatsApp antes de enviar mensagens.',
        );
      const envio = await sendMessage(
        sessao,
        cliente,
        mensagem,
        undefined,
        pix,
        { connection },
      );
      if (envio.pending || (envio.ok && envio.confirmed !== true))
        throw new CreditosError(
          'Renovação não salva: o WhatsApp não confirmou o envio da mensagem. Ela ainda pode chegar; confira a conversa antes de tentar novamente.',
        );
      if (!envio.ok)
        throw new CreditosError(
          'Renovação não salva: não foi possível enviar a mensagem pelo WhatsApp. ' +
            (envio.error || 'Confira a conexão e tente novamente.'),
        );
    } catch (error) {
      if (error instanceof CreditosError) throw error;
      throw new CreditosError(
        'Renovação não salva: o WhatsApp não confirmou o envio da mensagem. Ela ainda pode chegar; confira a conversa antes de tentar novamente.',
      );
    }
  }
  return {
    normalizePhoneInput,
    sessaoWhatsappPrincipal,
    resolverServidorDoCliente,
    registrarTransacaoCliente,
    mensagemDaRenovacao,
    confirmarMensagemRenovacao,
  };
}
