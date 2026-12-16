// Tabelas e colunas de Relatórios, Cupons e Indicações. Só acrescenta: nada
// existente é apagado ou alterado, e as colunas novas aceitam NULL.
import { execute as defaultExecute, queryRows as defaultQueryRows } from '../../core/db/mysql.ts';

const COLUMNS: [table: string, column: string, definition: string][] = [
  ['pagamentos', 'cupom_id', 'INT NULL'],
  // Valor sem desconto: a renovação confere os planos por ele.
  ['pagamentos', 'valor_original', 'DECIMAL(12,2) NULL'],
  ['clientes', 'indicado_por', 'INT NULL'],
  // Dias de bônus para quem indica (0 = desligado).
  ['users', 'indicacao_dias', 'INT NOT NULL DEFAULT 0'],
];

let ready: Promise<void> | null = null;

export async function createGrowthSchema(execute = defaultExecute, queryRows = defaultQueryRows) {
  await execute(`CREATE TABLE IF NOT EXISTS cupons (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    codigo VARCHAR(30) NOT NULL,
    tipo VARCHAR(12) NOT NULL,
    valor DECIMAL(12,2) NOT NULL,
    validade DATE NULL,
    limite_usos INT NULL,
    uso_unico_cliente TINYINT(1) NOT NULL DEFAULT 1,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY cupons_codigo (user_id, codigo)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await execute(`CREATE TABLE IF NOT EXISTS indicacao_recompensas (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    indicador_id INT NOT NULL,
    indicado_id INT NOT NULL,
    dias INT NOT NULL,
    vencimento_anterior DATE NULL,
    vencimento_novo DATE NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY indicacao_recompensas_indicado (user_id, indicado_id),
    INDEX indicacao_recompensas_indicador (user_id, indicador_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  for (const [table, column, definition] of COLUMNS) {
    const existing = await queryRows(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table AND COLUMN_NAME = :column LIMIT 1`,
      { table, column },
    );
    if (!existing.length)
      await execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Uma vez por processo; se falhar, a próxima chamada tenta de novo.
export function ensureGrowthSchema() {
  ready ??= createGrowthSchema().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}
