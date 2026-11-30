import {
  readClientFilters,
  writeClientFilters,
} from './clients/filters.ts';

export const clientSortColumns = [
  'nome',
  'whatsapp',
  'plano',
  'valor',
  'servidor',
  'aplicativo',
  'vencimento',
  'status',
];
export function clientListQuery(
  input: string | URLSearchParams | Record<string, unknown> = '',
) {
  const params =
    typeof input === 'string' || input instanceof URLSearchParams
      ? new URLSearchParams(input)
      : new URLSearchParams(
          Object.entries(input).flatMap(([key, value]) =>
            value == null
              ? []
              : [[key, String(Array.isArray(value) ? value[0] : value)]],
          ),
        );
  const filters = readClientFilters(params.toString());
  const clean = new URLSearchParams(writeClientFilters(filters));
  const rawClientId = params.get('cliente') || '';
  const clientId = /^[1-9]\d*$/.test(rawClientId) && Number.isSafeInteger(Number(rawClientId))
    ? Number(rawClientId)
    : null;
  if (clientId) clean.set('cliente', String(clientId));
  const positive = (value: string, fallback: number) =>
    Number.isSafeInteger(Number(value)) && Number(value) > 0
      ? Number(value)
      : fallback;
  const page = Math.min(100000, positive(params.get('pagina'), 1));
  const size = [25, 50, 100].includes(Number(params.get('por_pagina')))
    ? Number(params.get('por_pagina'))
    : 50;
  const column = clientSortColumns.includes(params.get('ordenar'))
    ? params.get('ordenar')
    : 'status';
  const direction = params.get('direcao') === 'asc' ? 'asc' : 'desc';
  if (params.get('arquivados') === '1') clean.set('arquivados', '1');
  if (params.get('testes') === '1') clean.set('testes', '1');
  if (page > 1) clean.set('pagina', String(page));
  if (size !== 50) clean.set('por_pagina', String(size));
  if (column !== 'status') clean.set('ordenar', column);
  if (direction !== 'desc') clean.set('direcao', direction);
  clean.sort();
  return { filters, clientId, page, size, column, direction, query: clean.toString() };
}

export function clientListPageUrl(query: string, page: number) {
  const params = new URLSearchParams(query);
  if (page > 1) params.set('pagina', String(page));
  else params.delete('pagina');
  const path = params.get('testes') === '1' ? '/clientes-em-teste' : '/clientes';
  return path + (params.size ? '?' + params.toString() : '');
}
