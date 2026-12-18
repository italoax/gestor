'use client';
import { startTransition, useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../../../shared/format.ts';
import { DashboardIcon as Icon } from './DashboardMotion.tsx';

export function SeriesChart({
  title,
  labels,
  series,
  money = false,
}: {
  title?: React.ReactNode;
  labels?: any[];
  series?: any[];
  money?: boolean;
}) {
  const [active, setActive] = useState(null);
  const chart = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(700);
  useEffect(() => {
    if (!chart.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, [labels.length]);
  const values = series.flatMap((item) => item.values);
  const min = Math.min(0, ...values),
    max = Math.max(1, ...values),
    range = max - min;
  const left = Math.max(50, String(Math.round(Math.max(Math.abs(min), Math.abs(max)))).length * 9 + 12);
  const plotWidth = Math.max(1, width - left - 24);
  const x = (index) => left + (index * plotWidth) / Math.max(1, labels.length - 1);
  const labelStep = Math.max(1, Math.ceil((labels.length - 1) / (width < 480 ? 3 : 7)));
  const yTicks = [...new Set([0, 1, 2, 3, 4].map((step) => {
    const value = min + (range * step) / 4;
    return money ? value : Math.round(value);
  }))];
  const y = (value) => 220 - ((Number(value || 0) - min) / range) * 190;
  const format = (value) => (money ? formatMoney(value) : String(value));
  return (
    <div className="native-series">
      {!labels.length ? (
        <div className="dist-empty">Sem dados no período</div>
      ) : (
        <>
          <svg
            ref={chart}
            viewBox={`0 0 ${width} 260`}
            role="img"
            aria-label={String(title)}
            className="native-chart"
          >
            {yTicks.map((value) => {
              return (
                <g key={value}>
                  <line
                    x1={left}
                    x2={width - 24}
                    y1={y(value)}
                    y2={y(value)}
                    stroke="var(--chart-grid)"
                  />
                  <text
                    x={left - 8}
                    y={y(value) + 4}
                    textAnchor="end"
                    fontSize="14"
                    fill="var(--muted)"
                  >
                    {Math.round(value)}
                  </text>
                </g>
              );
            })}
            {series.map((item) => (
              <g key={item.label}>
                <polyline
                  className="dash-series-line"
                  pathLength="1"
                  fill="none"
                  stroke={item.color}
                  strokeWidth="2.5"
                  points={labels
                    .map((_, index) => `${x(index)},${y(item.values[index])}`)
                    .join(' ')}
                />
                {labels.map((label, index) => (
                  <circle
                    className="dash-series-point"
                    key={index}
                    cx={x(index)}
                    cy={y(item.values[index])}
                    r={active === index || labels.length === 1 ? 4 : 2.5}
                    fill={item.color}
                  >
                    <title>
                      {`${label}: ${item.label} ${format(item.values[index] || 0)}`}
                    </title>
                  </circle>
                ))}
              </g>
            ))}
            {labels.map((label, index) => (
              <g key={index}>
                {(index === 0 ||
                  index === labels.length - 1 ||
                  index % labelStep === 0) && (
                  <text
                    x={x(index)}
                    y="246"
                    textAnchor="middle"
                    fontSize="14"
                    fill="var(--muted)"
                  >
                    {label}
                  </text>
                )}
                <rect
                  x={
                    x(index) -
                    Math.max(10, plotWidth / 2 / Math.max(1, labels.length - 1))
                  }
                  y="15"
                  width={Math.max(20, plotWidth / Math.max(1, labels.length - 1))}
                  height="210"
                  fill="transparent"
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() => setActive(null)}
                />
              </g>
            ))}
          </svg>
          <div className="native-chart-legend" aria-live="polite">
            {active !== null && <strong>{labels[active]}</strong>}
            {series.map((item) => (
              <span key={item.label}>
                <i style={{ backgroundColor: item.color }} />
                {item.label}
                {active !== null && `: ${format(item.values[active] || 0)}`}
              </span>
            ))}
          </div>
          <details className="native-chart-data">
            <summary>Ver dados do gráfico</summary>
            <div className="table-wrap">
              <table className="native-chart-table">
                <thead>
                  <tr>
                    <th scope="col">Dia</th>
                    {series.map((item) => (
                      <th scope="col" key={item.label}>
                        {item.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {labels.map((label, index) => {
                    // Dias sem movimento ficam apagados; os com valor se destacam.
                    const empty = series.every(
                      (item) => !Number(item.values[index]),
                    );
                    return (
                      <tr key={index} data-empty={empty || undefined}>
                        <th scope="row">{label}</th>
                        {series.map((item) => (
                          <td key={item.label}>
                            {format(item.values[index] || 0)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Total</th>
                    {series.map((item) => (
                      <td key={item.label}>
                        {format(
                          item.values.reduce(
                            (sum, value) => sum + (Number(value) || 0),
                            0,
                          ),
                        )}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
function heat(ratio) {
  return `color-mix(in srgb, var(--chart-map-high) ${20 + Math.max(0, Math.min(1, ratio)) * 80}%, var(--chart-map-low))`;
}
// Guardados entre as visitas para o mapa não voltar a "Carregando".
const loadedMaps: Record<string, any> = {};
export function GeographyMap({ data, kind }: { data?: any; kind?: any }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState(loadedMaps[kind] ?? null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (loadedMaps[kind]) return setMap(loadedMaps[kind]);
    let cancelled = false;
    let observer: IntersectionObserver | undefined;
    const loadMap = () => {
      if (cancelled) return;
      const module =
        kind === 'estados'
          ? import('@svg-maps/brazil')
          : import('@svg-maps/world');
      module
        .then((value) => {
          loadedMaps[kind] = value.default;
          if (!cancelled) startTransition(() => setMap(value.default));
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    };
    if ('IntersectionObserver' in window && container.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          loadMap();
        },
        { rootMargin: '200px' },
      );
      observer.observe(container.current);
    } else loadMap();
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [kind]);
  const key = kind === 'estados' ? 'uf' : 'code';
  const counts = Object.fromEntries(
    data.top.map((item) => [item[key], Number(item.total)]),
  );
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div
      className="dist-card map-card dash-motion-card"
      data-dash-reveal
      ref={container}
    >
      <div className="dist-head spread">
        <span className="dash-distribution-title">
          <Icon name="users" />
          {kind === 'estados' ? 'Clientes por estado' : 'Clientes por país'}
        </span>
        <span className="dist-total">
          Total: <strong>{data.total}</strong>
        </span>
      </div>
      <p className="dash-period-context">Estimado pelo telefone.</p>
      <div className="map-layout">
        <div className="map-legend">
          <span>{Math.max(0, ...Object.values(counts))}</span>
          <i className="map-scale" />
          <span>0</span>
        </div>
        <div className={`map-figure ${kind === 'paises' ? 'world' : ''}`}>
          {map ? (
            <svg
              viewBox={map.viewBox}
              className="map-svg dash-map-enter"
              role="img"
              aria-label={
                kind === 'estados'
                  ? 'Distribuição de clientes por estado'
                  : 'Distribuição de clientes por país'
              }
            >
              <metadata>
                Mapas: Victor Cazanave / SVG Maps.
                https://github.com/VictorCazanave/svg-maps. Licença CC BY 4.0:
                https://creativecommons.org/licenses/by/4.0/. Cores adaptadas.
              </metadata>
              {map.locations.map((location) => {
                const code = location.id
                    .replace(/[^a-z]/gi, '')
                    .slice(-2)
                    .toUpperCase(),
                  total = counts[code] || 0;
                return (
                  <path
                    key={location.id}
                    d={location.path}
                    className={`map-area ${total ? 'on' : ''}`}
                    style={{
                      fill: total
                        ? heat(total / max)
                        : 'var(--map-empty, rgba(148,163,184,.14))',
                    }}
                  >
                    <title>
                      {location.name}: {total}
                    </title>
                  </path>
                );
              })}
            </svg>
          ) : (
            <div className="map-fallback" role="status">
              {failed ? 'Mapa indisponível' : 'Carregando mapa...'}
            </div>
          )}
        </div>
        <div className="map-aside">
          <div className="map-aside-title">
            {kind === 'estados' ? 'Top Estados' : 'Top Países'}
          </div>
          {data.top.length ? (
            <ol className="map-rank">
              {data.top.slice(0, 8).map((item, index) => (
                <li key={item[key]}>
                  <span>
                    {index + 1}. {kind === 'estados' ? item.uf : item.nome}
                  </span>
                  <strong>{item.total}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <div className="map-rank-empty">—</div>
          )}
        </div>
      </div>
    </div>
  );
}
