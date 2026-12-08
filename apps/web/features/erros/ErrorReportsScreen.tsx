'use client';
import { useState } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';

interface ErrorReport {
  id: number;
  source: 'servidor' | 'navegador';
  message: string;
  stack: string | null;
  path: string | null;
  userAgent: string | null;
  userId: number | null;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  recent: boolean;
}

const filters = [
  ['todos', 'Todos'],
  ['servidor', 'Servidor'],
  ['navegador', 'Navegador'],
] as const;

const vezes = (n: number) => (n === 1 ? '1 vez' : `${n.toLocaleString('pt-BR')} vezes`);

function ErrorItem({ report }: { report: ErrorReport }) {
  return (
    <li className="erro-item" data-recent={report.recent ? '' : undefined}>
      <div className="erro-head">
        <span className={`badge ${report.source === 'servidor' ? 'badge-red' : 'badge-yellow'}`}>
          {report.source === 'servidor' ? 'Servidor' : 'Navegador'}
        </span>
        <strong className="erro-message">{report.message}</strong>
      </div>
      <p className="erro-meta muted">
        <span>Última vez: {report.lastSeen}</span>
        <span>{vezes(report.occurrences)}</span>
        {report.path && <span>Página: {report.path}</span>}
      </p>
      {(report.stack || report.userAgent || report.userId) && (
        <details className="erro-details">
          <summary>Detalhes técnicos</summary>
          <dl>
            <dt>Primeira vez</dt>
            <dd>{report.firstSeen}</dd>
            {report.userId && (
              <>
                <dt>Conta</dt>
                <dd>#{report.userId}</dd>
              </>
            )}
            {report.userAgent && (
              <>
                <dt>Navegador</dt>
                <dd>{report.userAgent}</dd>
              </>
            )}
          </dl>
          {report.stack && <pre>{report.stack}</pre>}
        </details>
      )}
    </li>
  );
}

export function ErrorReportsScreen({ data }: { data?: any }) {
  const reports: ErrorReport[] = data.reports || [];
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('todos');
  const visible = filter === 'todos' ? reports : reports.filter((item) => item.source === filter);
  const recent = reports.filter((item) => item.recent).length;
  return (
    <NativePanel data={data} path="/admin/erros">
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/native-errors.css')} precedence="panel" />
      <div className="container page-erros" data-react-page="erros">
        <div className="erros-heading">
          <p className="muted">
            {reports.length
              ? `${reports.length} ${reports.length === 1 ? 'erro diferente' : 'erros diferentes'} nos últimos 30 dias · ${recent} nas últimas 24 horas`
              : 'Nenhum erro registrado nos últimos 30 dias.'}
          </p>
          {reports.length > 0 && (
            <div className="erros-filter" role="group" aria-label="Filtrar por origem">
              {filters.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`btn ${filter === value ? 'btn-primary' : 'btn-muted'}`}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {reports.length === 0 ? (
          <div className="erros-empty">
            <Icon name="check" />
            <p>Tudo certo por aqui. Quando algo falhar no servidor ou na tela de alguém, aparece nesta lista.</p>
          </div>
        ) : visible.length === 0 ? (
          <p className="muted">Nenhum erro desta origem.</p>
        ) : (
          <ul className="erros-list">
            {visible.map((report) => (
              <ErrorItem key={report.id} report={report} />
            ))}
          </ul>
        )}
      </div>
    </NativePanel>
  );
}
