import { randomUUID } from 'node:crypto';

export async function queuePaymentConfirmation(
  connection,
  paymentId,
  userId,
  clientId,
) {
  await connection.execute(
    `INSERT IGNORE INTO payment_whatsapp_confirmations
      (payment_id, user_id, cliente_id, status)
      VALUES (:paymentId, :userId, :clientId, 'aguardando')`,
    { paymentId, userId, clientId },
  );
}

export function createPaymentConfirmationDelivery({
  ensureSchema,
  execute,
  sendMessage,
  queryRows = undefined,
  onError = (_error: unknown) => {},
}) {
  const deliver = async (userId, clientId, paymentId) => {
    await ensureSchema();
    const params = { userId, clientId, paymentId, claimToken: randomUUID() };
    // Autocommit antes do POST: callbacks concorrentes e reinícios não podem
    // repetir uma confirmação que pode ter chegado ao WhatsApp.
    const claim = await execute(
      `UPDATE payment_whatsapp_confirmations SET status='enviando', claim_token=:claimToken
        WHERE payment_id=:paymentId AND user_id=:userId AND cliente_id=:clientId AND status='aguardando'`,
      params,
    );
    if (claim.affectedRows !== 1) return false;
    let status = 'incerto';
    try {
      const sent = await sendMessage(userId, clientId);
      status = sent === false ? 'ignorado' : 'enviado';
      return sent;
    } catch (error) {
      // Apenas uma recusa comprovada antes do envio libera nova tentativa.
      if (error?.retrySafe === true) status = 'aguardando';
      throw error;
    } finally {
      await execute(
        `UPDATE payment_whatsapp_confirmations SET status=:status
          WHERE payment_id=:paymentId AND user_id=:userId AND cliente_id=:clientId
            AND claim_token=:claimToken AND status='enviando'`,
        { ...params, status },
      );
    }
  };
  return Object.assign(deliver, {
    async reconcile(signal?: AbortSignal) {
      if (!queryRows || signal?.aborted) return;
      await ensureSchema();
      // O pagamento já foi validado e aprovado. Recuperar o WhatsApp não precisa
      // consultar o gateway novamente nem depende de outro webhook.
      const rows = await queryRows(
        `SELECT confirmations.payment_id AS paymentId, confirmations.user_id AS userId,
          confirmations.cliente_id AS clientId FROM payment_whatsapp_confirmations confirmations
          JOIN pagamentos p ON p.id=confirmations.payment_id AND p.user_id=confirmations.user_id
            AND p.cliente_id=confirmations.cliente_id AND p.status='approved'
          WHERE confirmations.status='aguardando' AND p.created_at > DATE_SUB(NOW(), INTERVAL 2 DAY)
          ORDER BY confirmations.updated_at, confirmations.payment_id LIMIT 40`,
      );
      for (let index = 0; index < rows.length; index += 3) {
        if (signal?.aborted) return;
        await Promise.all(
          rows
            .slice(index, index + 3)
            .map((row) =>
              deliver(row.userId, row.clientId, row.paymentId).catch(onError),
            ),
        );
      }
    },
  });
}
