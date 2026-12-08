'use client';
import { useEffect, useRef, useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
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

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Sem a API (endereço sem https): cai no jeito antigo.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    setState((await copyText(text)) ? 'ok' : 'fail');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1800);
  }
  return (
    <button
      type="button"
      className={`btn btn-muted erro-copy${state === 'ok' ? ' is-copied' : ''}`}
      onClick={() => void copy()}
      title="Copia o registro técnico desta caixa"
    >
      <Icon name={state === 'ok' ? 'check' : 'copy'} />
      <span aria-live="polite">
        {state === 'ok' ? 'Copiado' : state === 'fail' ? 'Não copiou' : 'Copiar'}
      </span>
    </button>
  );
}

function ResolveForm({ report, token }: { report: ErrorReport; token?: string }) {
  const submit = useNativeSubmit(
    'Apagar este erro da lista? Se ele acontecer de novo, volta a aparecer.',
  );
  return (
    <form
      className="erro-resolve"
      method="post"
      action={`/admin/erros/${report.id}/apagar`}
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <button type="submit" className="btn btn-muted" title="Já foi resolvido: apaga da lista">
        <Icon name="check" />
        <span>Resolvido</span>
      </button>
    </form>
  );
}

function ErrorItem({ report, token }: { report: ErrorReport; token?: string }) {
  return (
    <li className="erro-item" data-recent={report.recent ? '' : undefined}>
      <div className="erro-head">
        <span className={`badge ${report.source === 'servidor' ? 'badge-red' : 'badge-yellow'}`}>
          {report.source === 'servidor' ? 'Servidor' : 'Navegador'}
        </span>
        <strong className="erro-message">{report.message}</strong>
        <ResolveForm report={report} token={token} />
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
          {report.stack && (
            <div className="erro-stack">
              <pre>{report.stack}</pre>
              <CopyButton text={report.stack} />
            </div>
          )}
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
              <ErrorItem key={report.id} report={report} token={data.page?.csrfToken} />
            ))}
          </ul>
        )}
      </div>
    </NativePanel>
  );
}
