import Link from 'next/link';
import { DashboardIcon as Icon } from './DashboardMotion.tsx';

// Agrupa por urgência: cada coluna mostra quem vence naquele período.
const groups = [
  { key: 'today', label: 'Hoje', match: (dias: number) => dias <= 0 },
  { key: 'tomorrow', label: 'Amanhã', match: (dias: number) => dias === 1 },
  { key: 'week', label: 'Esta semana', match: (dias: number) => dias >= 2 && dias <= 7 },
  { key: 'later', label: 'Depois', match: (dias: number) => dias > 7 },
];

export function DashboardUpcoming({ items = [] }: { items?: any[] }) {
  const columns = groups
    .map((group) => ({
      ...group,
      clients: items.filter((item) => group.match(Number(item.dias))),
    }))
    .filter((group) => group.clients.length);
  return (
    <section className="dash-upcoming" aria-labelledby="dash-upcoming-title">
      <div className="dash-upcoming-heading">
        <h2 id="dash-upcoming-title">
          <Icon name="clock" /> Próximos vencimentos
        </h2>
      </div>
      {columns.length ? (
        <div className="dash-due-board">
          {columns.map((group) => (
            <div key={group.key} className="dash-due-col" data-due={group.key}>
              <h3 className="dash-due-head">
                <span>{group.label}</span>
                <b>{group.clients.length}</b>
              </h3>
              <ul className="dash-due-list">
                {group.clients.map((item) => (
                  <li key={`${item.id}-${item.conta || ''}`}>
                    <Link
                      className="dash-due-item"
                      href={`/clientes?cliente=${encodeURIComponent(item.id)}`}
                      prefetch={false}
                      aria-label={`${item.nome}${item.conta ? `, ${item.conta}` : ''}${item.plano ? `, plano ${item.plano}` : ''}${item.status === 'Inativo' ? ', inativo' : ''}, vence ${Number(item.dias) <= 0 ? 'hoje' : Number(item.dias) === 1 ? 'amanhã' : `em ${item.dias} dias`}. Ver cliente.`}
                    >
                      <span className="dash-due-avatar" aria-hidden="true">
                        {String(item.nome || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="dash-due-name">
                        <strong>{item.nome}</strong>
                        <small>
                          {[item.plano, item.conta, item.status === 'Inativo' ? 'Inativo' : '']
                            .filter(Boolean)
                            .join(' · ') || 'Sem plano'}
                        </small>
                      </span>
                      {Number(item.dias) > 1 && (
                        <span className="dash-due-days">{item.dias} dias</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="dist-empty">Nenhum vencimento próximo.</p>
      )}
    </section>
  );
}
