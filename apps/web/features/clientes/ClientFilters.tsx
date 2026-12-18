import {
  clientSituations,
  clientDuePeriods,
} from '../../../../shared/clients/filters.ts';
import type { useClientFilters } from './useClientFilters.ts';

export function ClientFiltersBar({
  control,
  clientes,
  planos,
  servidores,
}: {
  control: ReturnType<typeof useClientFilters>;
  clientes: any[];
  planos: any[];
  servidores: any[];
}) {
  const { filters, change } = control;
  const options = (field: 'plano' | 'servidor', catalog: any[]) =>
    Array.from(
      new Set(
        [
          ...catalog.map((item) => item.nome),
          ...clientes.flatMap((client) => [
            client[field],
            client.adicional?.[field],
          ]),
          filters[field],
        ].filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // A busca tem o próprio botão de limpar.
  const fieldActive = Boolean(
    filters.servidor || filters.plano || filters.situacao || filters.vencimento,
  );
  const invalidRange =
    filters.vencimento === 'periodo' &&
    filters.de &&
    filters.ate &&
    filters.de > filters.ate;
  return (
    <section className="client-filter-panel" aria-label="Filtros de clientes">
      <div className="client-filter-grid">
        {[
          [
            'servidor',
            'Servidor',
            'Todos',
            options('servidor', servidores).map((value) => [value, value]),
          ],
          [
            'plano',
            'Plano',
            'Todos',
            options('plano', planos).map((value) => [value, value]),
          ],
          ['situacao', 'Situação', 'Todas', clientSituations],
          ['vencimento', 'Vencimento', 'Todos', clientDuePeriods],
        ].map(
          ([key, label, placeholder, items]: [
            string,
            string,
            string,
            string[][],
          ]) => (
            <label
              key={key}
              className={`client-filter-field${filters[key] ? ' is-active' : ''}`}
            >
              <span>{label}</span>
              <select
                className="input"
                name={`filtro-${key}`}
                value={filters[key]}
                onChange={(event) =>
                  change(key as keyof typeof filters, event.target.value)
                }
              >
                <option value="">{placeholder}</option>
                {items.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          ),
        )}
        {filters.vencimento === 'periodo' &&
          (['de', 'ate'] as const).map((key) => (
            <label className="client-filter-field" key={key}>
              <span>
                {key === 'de' ? 'Vence a partir de' : 'Vence até'}
              </span>
              <input
                type="date"
                className="input"
                name={`filtro-${key}`}
                value={filters[key]}
                aria-invalid={Boolean(invalidRange)}
                aria-describedby={
                  invalidRange ? 'client-filter-range-error' : undefined
                }
                onChange={(event) => change(key, event.target.value)}
              />
            </label>
          ))}
      </div>
      {invalidRange && (
        <p id="client-filter-range-error" role="alert">
          A data final deve ser igual ou posterior à inicial.
        </p>
      )}
      {fieldActive && (
        <div className="client-filter-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={control.clear}
          >
            Limpar filtros
          </button>
        </div>
      )}
    </section>
  );
}
