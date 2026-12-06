import { execute } from '../../core/db/mysql.ts';

let ready: Promise<void> | undefined;
export function ensureTermsAcceptancesSchema() {
  return (ready ??= execute(`CREATE TABLE IF NOT EXISTS site_terms_acceptances (
    id CHAR(36) NOT NULL PRIMARY KEY,
    accepted_at DATETIME(3) NOT NULL,
    terms_version VARCHAR(32) NOT NULL,
    privacy_version VARCHAR(32) NOT NULL,
    acceptance_text VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL,
    INDEX site_terms_acceptances_date (accepted_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
    .then(() => {})
    .catch((error) => {
      ready = undefined;
      throw error;
    }));
}
