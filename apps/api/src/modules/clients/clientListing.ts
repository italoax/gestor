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
  if (filters.situacao === 'ativos')
    conditions.push(testes ? `${expiration} > :agora` : "c.status = 'Ativo' AND c.vencimento >= :today");
  if (filters.situacao === 'vencidos')
    conditions.push(testes ? `${expiration} <= :agora` : "c.status = 'Ativo' AND c.vencimento < :today");
  if (filters.situacao === 'inativos') conditions.push("c.status = 'Inativo'");
  const periods = {
    hoje: 'c.vencimento = :today',
    amanha: 'c.vencimento = DATE_ADD(:today, INTERVAL 1 DAY)',
    ontem: 'c.vencimento = DATE_SUB(:today, INTERVAL 1 DAY)',
    'atrasados-7':
      `c.status = '${activeStatus}' AND c.vencimento < DATE_SUB(:today, INTERVAL 7 DAY)`,
  };
  if (periods[filters.vencimento]) conditions.push(periods[filters.vencimento]);
  if (filters.vencimento === 'periodo')
    for (const [key, operator] of [
      ['de', '>='],
      ['ate', '<='],
    ])
      if (filters[key]) {
        params[key] = filters[key];
        conditions.push(`c.vencimento ${operator} :${key}`);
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
