import { utcTimestamp } from '../../../../../shared/displayDate.ts';

export async function ensureClientHistorySchema(execute, queryRows) {
  await execute(`CREATE TABLE IF NOT EXISTS client_activity (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL, cliente_id INT NOT NULL,
    tipo VARCHAR(24) NOT NULL, titulo VARCHAR(190) NOT NULL,
    detalhe VARCHAR(1000) NOT NULL,
    whatsapp_session VARCHAR(128) NULL, whatsapp_message_id VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX client_activity_owner_time (user_id, cliente_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  for (const [column, definition] of [
    ['whatsapp_session', 'VARCHAR(128) NULL'],
    ['whatsapp_message_id', 'VARCHAR(255) NULL'],
  ]) {
    const existing = await queryRows(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='client_activity' AND COLUMN_NAME=:column LIMIT 1`,
      { column },
    );
    if (!existing.length)
      await execute(`ALTER TABLE client_activity ADD COLUMN ${column} ${definition}`);
  }
}

export function createClientActivityWriter(execute) {
  return async (
    event: {
      userId: number;
      clientId: number;
      type: string;
      title: string;
      detail?: string;
      whatsappSession?: string;
      whatsappMessageId?: string;
    },
    connection?,
  ) => {
    const sql = `INSERT INTO client_activity
      (user_id, cliente_id, tipo, titulo, detalhe, whatsapp_session, whatsapp_message_id)
      VALUES (:userId, :clientId, :type, :title, :detail, :whatsappSession, :whatsappMessageId)`;
    const values = {
      ...event,
      title: event.title.slice(0, 190),
      detail: (event.detail || '').slice(0, 1000),
      whatsappSession: event.whatsappSession || null,
      whatsappMessageId: event.whatsappMessageId || null,
    };
    if (connection) await connection.execute(sql, values);
    else await execute(sql, values);
  };
}

export async function readClientHistory(db, userId: number, rawId: unknown) {
  const clientId = Number(rawId);
  if (!Number.isSafeInteger(clientId) || clientId < 1) return null;
  const client = await db.queryOne(
    'SELECT id, nome, created_at AS createdAt FROM clientes WHERE id = :clientId AND user_id = :userId LIMIT 1',
    { clientId, userId },
  );
  if (!client) return null;
  const params = { clientId, userId };
  const [activities, transactions, payments, messages, whatsappMessages] =
    await Promise.all([
    db.queryRows(
      `SELECT a.id, a.tipo, a.titulo, a.detalhe, a.whatsapp_message_id AS whatsappMessageId,
              d.status AS deliveryStatus, a.created_at AS occurredAt
         FROM client_activity a
         LEFT JOIN whatsapp_message_deliveries d
           ON d.session_name=a.whatsapp_session AND d.message_id=a.whatsapp_message_id
          AND d.user_id=a.user_id AND d.cliente_id=a.cliente_id
        WHERE a.user_id = :userId AND a.cliente_id = :clientId
        ORDER BY a.created_at DESC, a.id DESC LIMIT 30`,
      params,
    ),
    db.queryRows(
      'SELECT id, descricao, plano, servidor, valor_venda AS amount, created_at AS occurredAt FROM transacoes WHERE user_id = :userId AND cliente_id = :clientId ORDER BY created_at DESC, id DESC LIMIT 30',
      params,
    ),
    db.queryRows(
      "SELECT id, valor AS amount, pago_em AS paidAt, renovado_em AS renewedAt FROM pagamentos WHERE user_id = :userId AND cliente_id = :clientId AND status = 'approved' ORDER BY id DESC LIMIT 30",
      params,
    ),
    db.queryRows(
      `SELECT a.id, a.regra_titulo AS title, a.status, d.status AS deliveryStatus,
              a.iniciado_em AS occurredAt
         FROM automation_delivery_attempts a
         LEFT JOIN whatsapp_message_deliveries d
           ON d.session_name=a.whatsapp_session AND d.message_id=a.whatsapp_message_id
        WHERE a.user_id = :userId AND a.cliente_id = :clientId
        ORDER BY a.iniciado_em DESC LIMIT 30`,
      params,
    ),
    db.queryRows(
      `SELECT d.session_name AS session, d.message_id AS messageId, d.status,
              d.updated_at AS occurredAt
         FROM whatsapp_message_deliveries d
        WHERE d.user_id=:userId AND d.cliente_id=:clientId
          AND NOT EXISTS (
            SELECT 1 FROM client_activity a WHERE a.user_id=d.user_id
              AND a.cliente_id=d.cliente_id AND a.whatsapp_session=d.session_name
              AND a.whatsapp_message_id=d.message_id
          )
          AND NOT EXISTS (
            SELECT 1 FROM automation_delivery_attempts a WHERE a.user_id=d.user_id
              AND a.cliente_id=d.cliente_id AND a.whatsapp_session=d.session_name
              AND a.whatsapp_message_id=d.message_id
          )
        ORDER BY d.updated_at DESC LIMIT 30`,
      params,
    ),
  ]);
  const events: any[] = [];
  const push = (key, type, title, detail, time, amount?) => {
    const occurredAt = utcTimestamp(time);
    if (occurredAt)
      events.push({
        key,
        type,
        title,
        detail,
        occurredAt,
        ...(amount == null ? {} : { amount: Number(amount) }),
      });
  };
  push('created', 'cadastro', 'Cliente cadastrado', '', client.createdAt);
  const deliveryLabels = {
    incerto: ['Envio sem confirmação', 'A mensagem ainda pode chegar; confira a conversa antes de reenviar.'],
    enviado: ['Mensagem enviada ao WhatsApp', 'Entrega ainda não confirmada.'],
    entregue: ['Mensagem entregue', 'Entrega confirmada pelo WhatsApp.'],
    lido: ['Mensagem lida', 'Leitura confirmada pelo WhatsApp.'],
    reproduzido: ['Mensagem de áudio reproduzida', 'Reprodução confirmada pelo WhatsApp.'],
  };
  for (const row of activities) {
    const delivery = row.whatsappMessageId
      ? deliveryLabels[row.deliveryStatus] || [
          'Mensagem enviada',
          row.detalhe,
        ]
      : [row.titulo, row.detalhe];
    push(
      `activity-${row.id}`,
      row.tipo,
      delivery[0],
      delivery[1],
      row.occurredAt,
    );
  }
  for (const row of transactions)
    push(
      `transaction-${row.id}`,
      'transacao',
      row.descricao || 'Transação registrada',
      [row.plano, row.servidor].filter(Boolean).join(' · '),
      row.occurredAt,
      row.amount,
    );
  for (const row of payments) {
    push(
      `payment-${row.id}`,
      'pagamento',
      'Pagamento recebido',
      row.renewedAt ? 'Renovação confirmada' : 'Aguardando renovação',
      row.paidAt,
      row.amount,
    );
    if (row.renewedAt)
      push(
        `renewal-${row.id}`,
        'renovacao',
        'Renovação confirmada',
        '',
        row.renewedAt,
      );
  }
  const statusLabels = {
    enviado: 'Aceita pelo WhatsApp; entrega ainda não confirmada.',
    nao_enviado: 'Não enviado',
    pendente: 'Em andamento',
    incerto: 'Sem confirmação',
  };
  for (const row of messages) {
    const messageStatus = row.deliveryStatus
      ? deliveryLabels[row.deliveryStatus]?.[1]
      : statusLabels[row.status] || 'Confira o envio';
    push(
      `message-${row.id}`,
      'mensagem',
      row.title || 'Mensagem automática',
      messageStatus,
      row.occurredAt,
    );
  }
  for (const row of whatsappMessages) {
    const [title, detail] = deliveryLabels[row.status] || [
      'Mensagem enviada',
      'Status de entrega indisponível.',
    ];
    push(
      `whatsapp-${row.session}-${row.messageId}`,
      'mensagem',
      title,
      detail,
      row.occurredAt,
    );
  }
  events.sort(
    (a, b) =>
      b.occurredAt.localeCompare(a.occurredAt) || a.key.localeCompare(b.key),
  );
  return {
    client: { id: client.id, name: client.nome },
    events: events.slice(0, 50),
    hasMore:
      events.length > 50 ||
      [activities, transactions, payments, messages, whatsappMessages].some(
        (rows) => rows.length === 30,
      ),
  };
}
