import { execute } from '../../core/db/mysql.ts';

let ready: Promise<void> | undefined;
export function ensurePaymentConfirmationsSchema() {
  return (ready ??=
    execute(`CREATE TABLE IF NOT EXISTS payment_whatsapp_confirmations (
    payment_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    user_id INT NOT NULL, cliente_id INT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'aguardando',
    claim_token CHAR(36) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX payment_confirmations_retry (status, updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
      .then(() => {})
      .catch((error) => {
        ready = undefined;
        throw error;
      }));
}
