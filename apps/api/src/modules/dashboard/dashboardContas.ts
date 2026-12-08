// Cada cliente pode ter até duas contas, cada uma com o seu vencimento.
// Esta tabela derivada tem uma linha por conta, para listar e contar
// vencimentos por conta (a segunda fica em clientes.plano_adicional).
const json = (campo: string) =>
  `JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.${campo}')) COLLATE utf8mb4_unicode_ci`;

export const contasSql = `(
  SELECT id, nome, telefone, vencimento, plano, valor, status, arquivado, servidor, 1 AS conta,
    plano_adicional IS NOT NULL AS duasContas,
    COALESCE(${json('servidor')} = servidor, 0) AS mesmoServidor
  FROM clientes WHERE user_id = :userId
  UNION ALL
  SELECT id, nome, telefone, CAST(${json('vencimento')} AS DATE), ${json('plano')},
    CAST(${json('valor')} AS DECIMAL(12,2)), status, arquivado, ${json('servidor')}, 2,
    1, COALESCE(${json('servidor')} = servidor, 0)
  FROM clientes WHERE user_id = :userId AND plano_adicional IS NOT NULL
) contas`;

// Nome da conta para mostrar ao lado do cliente; null quando ele tem uma só.
export function rotuloConta(row: {
  duasContas?: unknown;
  mesmoServidor?: unknown;
  servidor?: unknown;
  conta?: unknown;
}): string | null {
  if (!Number(row.duasContas)) return null;
  const servidor = String(row.servidor || 'Servidor');
  return Number(row.mesmoServidor)
    ? `${servidor} · conta ${Number(row.conta)}`
    : servidor;
}
