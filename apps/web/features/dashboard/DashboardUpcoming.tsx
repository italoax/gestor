import Link from 'next/link';
import { DashboardIcon as Icon } from './DashboardMotion.tsx';

export function DashboardUpcoming({ items = [] }: { items?: any[] }) {
  const situation = (item: any) => ['Ativo', 'Inativo'].includes(item.status)
    ? item.status : 'Situação não informada';
  const rows = (clients: any[]) => clients.map((item) => (
    <Link
      key={item.id}
      className="dist-row link"
      href={`/clientes?cliente=${encodeURIComponent(item.id)}`}
      prefetch={false}
      aria-label={`${item.nome}, ${item.plano ? `plano ${item.plano}, ` : ''}${situation(item).toLowerCase()}. Ver cliente.`}
    >
      <span className="dash-upcoming-client">
        <strong>{item.nome}</strong>
        {item.plano && <small>Plano {item.plano}</small>}
        <small>{situation(item)}</small>
      </span>
      <span className={`dash-pill ${Number(item.dias) <= 1 ? 'today' : ''}`}>
        {Number(item.dias) === 0 ? 'Hoje' : Number(item.dias) === 1 ? 'Amanhã' : `em ${item.dias} dias`}
      </span>
    </Link>
  ));
  return (
    <section className="dash-upcoming" aria-labelledby="dash-upcoming-title" aria-describedby="dash-upcoming-scope">
      <div className="dash-upcoming-heading">
        <h2 id="dash-upcoming-title"><Icon name="clock" /> Próximos vencimentos</h2>
        <Link href="/clientes" prefetch={false}>Ver todos os clientes</Link>
      </div>
      <p className="dash-upcoming-scope" id="dash-upcoming-scope">Clientes ativos e inativos, pelo vencimento do acesso principal.</p>
      {items.length ? <>
        <div className="dist-list">{rows(items.slice(0, 4))}</div>
        {items.length > 4 && <details className="dash-upcoming-more">
          <summary>Ver mais {items.length - 4} vencimentos</summary>
          <div className="dist-list">{rows(items.slice(4))}</div>
        </details>}
      </> : <p className="dist-empty">Nenhum vencimento futuro. <Link href="/clientes" prefetch={false}>Consultar clientes</Link></p>}
    </section>
  );
}
