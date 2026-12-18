import { queryOne } from '../../core/db/mysql.ts';
const cache = new Map();
const TTL_MS = 60000;
export async function getPixConfig(userId, connection?) {
  const agora = Date.now();
  const cached = cache.get(userId);
  if (cached && cached.expira > agora) return cached.valor;
  const one = connection
    ? async (sql, params) => (await connection.query(sql, params))[0][0]
    : queryOne;
  const row = await one(
    `SELECT pix_chave AS pixChave, pix_nome AS pixNome, pix_tipo AS pixTipo
       FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const valor = {
    pixChave: row?.pixChave ?? null,
    pixNome: row?.pixNome ?? null,
    pixTipo: row?.pixTipo ?? null,
  };
  cache.set(userId, { valor, expira: agora + TTL_MS });
  return valor;
}
// Invalida o cache de um user (chamar quando ele salvar a chave em Configurações).
export function invalidarPixConfig(userId) {
  cache.delete(userId);
}
