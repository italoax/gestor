import { execute } from '../../core/db/mysql.ts';

let schemaReady: Promise<void> | undefined;
let lastCleanupAt = 0;

export function ensureWhatsappDeliverySchema() {
  return (schemaReady ??= execute(`CREATE TABLE IF NOT EXISTS whatsapp_message_deliveries (
    session_name VARCHAR(128) NOT NULL,
    message_id VARCHAR(255) NOT NULL,
    user_id INT NULL,
    cliente_id INT NULL,
    status VARCHAR(20) NOT NULL,
    status_rank TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (session_name, message_id),
    INDEX whatsapp_delivery_owner_client_time (user_id, cliente_id, updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).then(() => undefined).catch((error) => {
    schemaReady = undefined;
    throw error;
  }));
}

const statusInfo = new Map<string, { status: string; rank: number }>([
  ['2', { status: 'enviado', rank: 2 }],
  ['server_ack', { status: 'enviado', rank: 2 }],
  ['sent', { status: 'enviado', rank: 2 }],
  ['3', { status: 'entregue', rank: 3 }],
  ['delivery_ack', { status: 'entregue', rank: 3 }],
  ['delivery-ack', { status: 'entregue', rank: 3 }],
  ['delivered', { status: 'entregue', rank: 3 }],
  ['4', { status: 'lido', rank: 4 }],
  ['read', { status: 'lido', rank: 4 }],
  ['read_ack', { status: 'lido', rank: 4 }],
  ['5', { status: 'reproduzido', rank: 5 }],
  ['played', { status: 'reproduzido', rank: 5 }],
  ['play_ack', { status: 'reproduzido', rank: 5 }],
]);

function statusFor(value: unknown) {
  const key = String(value ?? '').trim().toLowerCase();
  return statusInfo.get(key);
}

async function upsertDelivery({ session, messageId, userId, clientId, status, rank }) {
  await execute(
    `INSERT INTO whatsapp_message_deliveries
      (session_name, message_id, user_id, cliente_id, status, status_rank)
     VALUES (:session, :messageId, :userId, :clientId, :status, :rank)
     ON DUPLICATE KEY UPDATE
       updated_at=IF(VALUES(status_rank)>status_rank,UTC_TIMESTAMP(),updated_at),
       user_id=COALESCE(VALUES(user_id),user_id),
       cliente_id=COALESCE(VALUES(cliente_id),cliente_id),
       status=IF(VALUES(status_rank)>status_rank,VALUES(status),status),
       status_rank=GREATEST(status_rank,VALUES(status_rank))`,
    { session, messageId, userId, clientId, status, rank },
  );
  if (Date.now() - lastCleanupAt > 60 * 60_000) {
    lastCleanupAt = Date.now();
    await execute(
      `DELETE FROM whatsapp_message_deliveries
        WHERE updated_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 90 DAY) LIMIT 1000`,
    );
  }
}

export async function registerWhatsappMessageDelivery(
  result: {
    messageId?: string;
    session?: string;
    confirmed?: boolean;
    delivered?: boolean;
  },
  client: Record<string, any>,
) {
  const session = String(result.session ?? '').trim();
  const messageId = String(result.messageId ?? '').trim();
  if (!session || !messageId) return;
  await ensureWhatsappDeliverySchema();
  await upsertDelivery({
    session: session.slice(0, 128),
    messageId: messageId.slice(0, 255),
    userId: Number(client.user_id ?? client.userId) || null,
    clientId: Number(client.id) || null,
    status: result.delivered
      ? 'entregue'
      : result.confirmed
        ? 'enviado'
        : 'incerto',
    rank: result.delivered ? 3 : result.confirmed ? 2 : 1,
  });
}

function eventItems(body: Record<string, any> | any[]) {
  if (Array.isArray(body)) return body;
  const data = body.data;
  const candidate =
    body.events ?? body.messages ?? body.updates ?? data ?? body.payload;
  if (Array.isArray(candidate)) return candidate;
  if (candidate && typeof candidate === 'object') return [candidate];
  return [body];
}

export async function acceptWhatsappDeliveryEvents(body: Record<string, any>) {
  const items = eventItems(body).slice(0, 100);
  await ensureWhatsappDeliverySchema();
  let processed = 0;
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const data = item.data && typeof item.data === 'object' ? item.data : item;
    const key = data.key ?? item.key ?? body.key ?? {};
    if (key.fromMe === false) continue;
    const session = String(item.session ?? data.session ?? body.session ?? '').trim();
    const messageId = String(
      key.id ?? data.messageId ?? item.messageId ?? body.messageId ?? '',
    ).trim();
    const update = data.update ?? item.update ?? body.update ?? {};
    const rawStatus =
      update.status ??
      data.deliveryStatus ??
      data.status ??
      data.ack ??
      item.status ??
      item.ack ??
      body.status;
    const status = statusFor(rawStatus);
    if (!session || !messageId || !status) continue;
    await upsertDelivery({
      session: session.slice(0, 128),
      messageId: messageId.slice(0, 255),
      userId: null,
      clientId: null,
      ...status,
    });
    processed++;
  }
  return processed;
}
