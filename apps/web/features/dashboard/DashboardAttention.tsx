'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardIcon as Icon } from './DashboardMotion.tsx';
import { formatMoney } from '../../../../shared/format.ts';
import type { DashboardAttention as AttentionData } from '../../../../shared/dashboard.ts';

export function DashboardAttention({
  data: initialData,
}: {
  data?: AttentionData;
}) {
  const [data, setAttention] = useState(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [expanded, setExpanded] = useState('');
  const available = Boolean(initialData);
  useEffect(() => {
    setAttention(initialData);
    setRefreshError('');
    setSessionExpired(false);
    setRefreshing(false);
    if (!available) return;
    const controller = new AbortController();
    let inFlight = false,
      lastAttempt = 0,
      nextAllowed = 0;
    const load = async () => {
      if (controller.signal.aborted || document.hidden || inFlight) return;
      if (navigator.onLine === false) {
        setRefreshError(
          'Sem conexão. Os últimos dados recebidos foram mantidos.',
        );
        return;
      }
      if (Date.now() < nextAllowed) return;
      inFlight = true;
      lastAttempt = Date.now();
      setRefreshing(true);
      try {
        const response = await fetch('/api/dashboard/pendencias', {
          cache: 'no-store',
          headers: { Accept: 'application/json', 'x-gestor-background': '1' },
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        });
        if (response.status === 429) {
          nextAllowed =
            Date.now() +
            Math.max(
              60,
              Math.min(300, Number(response.headers.get('retry-after')) || 60),
            ) *
              1000;
          throw new Error(
            'O servidor limitou as atualizações temporariamente. As pendências continuarão sendo atualizadas automaticamente.',
          );
        }
        if (
          response.redirected ||
          response.status === 401 ||
          response.status === 403
        ) {
          setSessionExpired(true);
          throw new Error(
            'Sua sessão não permite atualizar as pendências. Entre novamente.',
          );
        }
        if (!response.ok)
          throw new Error(
            'Não foi possível atualizar as pendências. Os últimos dados recebidos foram mantidos.',
          );
        const result = await response.json();
        const value = result.attention;
        if (
          !controller.signal.aborted &&
          result.ok &&
          /^\d{4}-\d{2}-\d{2}$/.test(value?.date) &&
          [
            value?.renewals?.count,
            value?.renewals?.amount,
            value?.deliveries?.failed,
            value?.deliveries?.uncertain,
            value?.dueToday?.count,
            value?.dueToday?.amount,
            value?.dueTomorrow?.count,
            value?.dueTomorrow?.amount,
          ].every(Number.isFinite)
        ) {
          setAttention(value);
          nextAllowed = 0;
          setRefreshError('');
          setSessionExpired(false);
        } else if (!controller.signal.aborted) {
          throw new Error(
            'A atualização retornou dados incompletos. Os últimos dados recebidos foram mantidos.',
          );
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setRefreshError(
            error instanceof Error && error.name === 'Error'
              ? error.message
              : 'Não foi possível atualizar as pendências. Confira sua conexão e tente novamente. Os últimos dados recebidos foram mantidos.',
          );
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setRefreshing(false);
      }
    };
    const resume = () => {
      if (Date.now() - lastAttempt >= 5000) void load();
    };
    const offline = () =>
      setRefreshError(
        'Sem conexão. Os últimos dados recebidos foram mantidos.',
      );
    if (navigator.onLine === false) offline();
    const timer = setInterval(() => void load(), 60_000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    window.addEventListener('offline', offline);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', offline);
    };
  }, [available, initialData]);
  if (!data) return null;
  const deliveries = data.deliveries.failed + data.deliveries.uncertain;
  const groups = [
    {
      key: 'renewals',
      count: data.renewals.count,
      tone: 'urgent',
      icon: 'card',
      title: 'Pagos aguardando renovação',
      badge: 'Prioridade',
      description: `${formatMoney(data.renewals.amount)} recebidos`,
      href: '/clientes#renovacoes-pendentes',
      action: 'Ver renovações',
    },
    {
      key: 'deliveries',
      count: deliveries,
      tone: 'warning',
      icon: 'message',
      title: 'Cobranças para revisar',
      badge: 'Revisar',
      description: [
        data.deliveries.failed && `${data.deliveries.failed} com falha`,
        data.deliveries.uncertain &&
          `${data.deliveries.uncertain} sem confirmação`,
      ]
        .filter(Boolean)
        .join(' · '),
      href: '/automacao?aba=central',
      action: 'Revisar envios',
    },
    {
      key: 'today',
      count: data.dueToday.count,
      tone: 'warning',
      icon: 'calendar',
      title: 'Vencem hoje',
      badge: 'Hoje',
      description: formatMoney(data.dueToday.amount),
      href: '/clientes?situacao=ativos&vencimento=hoje',
      action: 'Ver clientes',
      clients: data.dueToday.clients,
    },
    {
      key: 'tomorrow',
      count: data.dueTomorrow.count,
      tone: 'info',
      icon: 'clock',
      title: 'Vencem amanhã',
      badge: 'Amanhã',
      description: formatMoney(data.dueTomorrow.amount),
      href: '/clientes?situacao=ativos&vencimento=amanha',
      action: 'Ver clientes',
      clients: data.dueTomorrow.clients,
    },
  ].filter((group) => group.count > 0);
  return (
    <section
      className="dash-attention"
      aria-labelledby="dash-attention-title"
      aria-busy={refreshing}
    >
      <header className="dash-attention-heading">
        <h2 id="dash-attention-title">Atenção hoje</h2>
      </header>
      <div
        className="dash-attention-status"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {refreshError ? (
          <p>
            {refreshError}{' '}
            {sessionExpired && <Link href="/login">Entrar novamente</Link>}
          </p>
        ) : refreshing ? (
          <p>Atualizando pendências. Aguarde.</p>
        ) : null}
      </div>
      {groups.length ? (
        <ul className="dash-attention-list">
          {groups.map((group) => (
            <li
              className="dash-attention-item dash-motion-card"
              data-dash-reveal
              data-priority={group.tone}
              data-attention-group={group.key}
              key={group.key}
            >
              <span className="dash-attention-icon" aria-hidden="true">
                <Icon name={group.icon} />
              </span>
              <div className="dash-attention-copy">
                <div className="dash-attention-label">
                  <h3>{group.title}</h3>
                  <span>{group.badge}</span>
                </div>
                <p>{group.description}</p>
              </div>
              <strong
                className="dash-attention-count"
                data-dash-number
                aria-label={`${group.count} ${group.key === 'renewals' ? 'pagamentos' : group.key === 'deliveries' ? 'envios' : 'clientes'}`}
              >
                {group.count}
              </strong>
              {group.clients?.length ? (
                <button
                  className="dash-attention-action"
                  type="button"
                  aria-expanded={expanded === group.key}
                  aria-controls={`dash-due-${group.key}`}
                  onClick={() =>
                    setExpanded((value) =>
                      value === group.key ? '' : group.key,
                    )
                  }
                >
                  {expanded === group.key ? 'Ocultar' : group.action}{' '}
                  <span className="dash-attention-chevron" aria-hidden="true">
                    ▾
                  </span>
                </button>
              ) : (
                <Link
                  className="dash-attention-action"
                  href={group.href}
                  prefetch={false}
                  aria-label={`${group.action}: ${group.title.toLowerCase()}`}
                >
                  {group.action} <span aria-hidden="true">→</span>
                </Link>
              )}
              {group.clients?.length && expanded === group.key ? (
                <div
                  className="dash-attention-clients"
                  id={`dash-due-${group.key}`}
                >
                  <ul>
                    {group.clients.map((client) => (
                      <li key={`${client.id}-${client.conta || ''}`}>
                        <Link
                          href={`/clientes?cliente=${encodeURIComponent(client.id)}`}
                          prefetch={false}
                        >
                          <span
                            className="dash-attention-avatar"
                            aria-hidden="true"
                          >
                            {client.nome.trim().charAt(0).toUpperCase() || '?'}
                          </span>
                          <span className="dash-attention-client">
                            <strong>{client.nome}</strong>
                            {(client.plano || client.conta) && (
                              <small>
                                {[client.plano, client.conta]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </small>
                            )}
                          </span>
                          <span className="dash-attention-value">
                            {formatMoney(client.valor)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {group.clients.length < group.count && (
                    <Link
                      className="dash-attention-more"
                      href={group.href}
                      prefetch={false}
                    >
                      Ver todos os {group.count} na lista de clientes →
                    </Link>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="dash-attention-empty" role="status">
          <strong>Tudo em dia</strong>
        </div>
      )}
    </section>
  );
}
