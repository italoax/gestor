import { clientListQuery } from '../../../../../shared/clientListQuery.ts';
import { appTodayIso, appNowSql } from '../../../../../shared/dates.ts';

export function clientListing(
  userId: number,
  archived: boolean,
  input = {},
  today = appTodayIso(),
  reference = new Date(),
) {
  const listing = clientListQuery({
    ...input,
    arquivados: archived ? '1' : '',
  });
  const { filters, column, direction } = listing;
  const testes = new URLSearchParams(listing.query).get('testes') === '1';
  const params: Record<string, unknown> = {
    userId,
    arq: archived ? 1 : 0,
    today,
  };
  const conditions = ['c.user_id = :userId', 'c.arquivado = :arq'];
  if (listing.clientId) {
    conditions.push('c.id = :clientId');
    params.clientId = listing.clientId;
  }
  conditions.push(testes ? "c.status = 'Teste'" : "COALESCE(c.status, 'Ativo') <> 'Teste'");
  const activeStatus = testes ? 'Teste' : 'Ativo';
  const expiration = "TIMESTAMP(c.vencimento, COALESCE(NULLIF(c.hora_vencimento, ''), '23:59:00'))";
  if (testes) params.agora = appNowSql(reference);
  const extra = (field: string) =>
    `JSON_UNQUOTE(JSON_EXTRACT(c.plano_adicional, '$.${field}'))`;
  if (filters.busca.trim()) {
    params.busca =
      '%' +
      filters.busca.trim().replace(/\s+/g, ' ').replace(/[!%_]/g, '!$&') +
      '%';
    conditions.push(
      `CONCAT_WS(' ',c.nome,c.user,c.telefone,c.email,c.plano,${extra('plano')},${extra('servidor')},c.servidor,c.aplicativo,${extra('aplicativo')}) COLLATE utf8mb4_unicode_ci LIKE :busca ESCAPE '!'`,
    );
  }
  if (filters.servidor || filters.plano) {
    const access = (additional: boolean) =>
      ['servidor', 'plano']
        .filter((field) => filters[field])
        .map(
          (field) => `${additional ? extra(field) : 'c.' + field} = :${field}`,
        )
        .join(' AND ');
    for (const field of ['servidor', 'plano'])
      if (filters[field]) params[field] = filters[field];
    conditions.push(`((${access(false)}) OR (${access(true)}))`);
  }
  // Cada conta do cliente tem o seu vencimento: os filtros de data olham as duas.
  const dueExtra = `CAST(${extra('vencimento')} AS DATE)`;
  const eitherDue = (test: (column: string) => string) =>
    `(${test('c.vencimento')} OR (${dueExtra} IS NOT NULL AND ${test(dueExtra)}))`;
  if (filters.situacao === 'ativos')
    conditions.push(
      testes
        ? `${expiration} > :agora`
        : `c.status = 'Ativo' AND c.vencimento >= :today AND (${dueExtra} IS NULL OR ${dueExtra} >= :today)`,
    );
  if (filters.situacao === 'vencidos')
    conditions.push(
      testes
        ? `${expiration} <= :agora`
        : `c.status = 'Ativo' AND ${eitherDue((due) => `${due} < :today`)}`,
    );
  if (filters.situacao === 'inativos') conditions.push("c.status = 'Inativo'");
  const periods = {
    hoje: eitherDue((due) => `${due} = :today`),
    amanha: eitherDue((due) => `${due} = DATE_ADD(:today, INTERVAL 1 DAY)`),
    ontem: eitherDue((due) => `${due} = DATE_SUB(:today, INTERVAL 1 DAY)`),
    'atrasados-7': `c.status = '${activeStatus}' AND ${eitherDue(
      (due) => `${due} < DATE_SUB(:today, INTERVAL 7 DAY)`,
    )}`,
  };
  if (periods[filters.vencimento]) conditions.push(periods[filters.vencimento]);
  if (filters.vencimento === 'periodo') {
    const range = (due: string) =>
      [
        ['de', '>='],
        ['ate', '<='],
      ]
        .filter(([key]) => filters[key])
        .map(([key, operator]) => `${due} ${operator} :${key}`)
        .join(' AND ');
    for (const key of ['de', 'ate'])
      if (filters[key]) params[key] = filters[key];
    if (filters.de || filters.ate) conditions.push(eitherDue(range));
  }
  const urgency = testes
    ? `-TIMESTAMPDIFF(MINUTE, :agora, ${expiration})`
    : "CASE WHEN c.status = 'Inativo' THEN -1000000 WHEN c.vencimento IS NULL THEN -100000 ELSE -DATEDIFF(c.vencimento, :today) END";
  const sorts = {
    nome: 'c.nome',
    whatsapp: 'c.telefone',
    plano: 'c.plano',
    valor: `COALESCE(c.valor,0) + COALESCE(CAST(${extra('valor')} AS DECIMAL(12,2)),0)`,
    servidor: 'c.servidor',
    aplicativo: 'c.aplicativo',
    vencimento: 'c.vencimento',
    status: urgency,
  };
  return {
    ...listing,
    params,
    where: conditions.map((value) => '(' + value + ')').join(' AND '),
    order: `${sorts[column]} ${direction.toUpperCase()}, c.nome ASC, c.id ASC`,
  };
}
