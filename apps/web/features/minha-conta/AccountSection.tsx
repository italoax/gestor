/** Título e explicação à esquerda, cartão com as opções à direita. */
export function AccountSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="account-section" aria-labelledby={`account-${id}`}>
      <header>
        <h2 id={`account-${id}`}>{title}</h2>
        <p>{description}</p>
      </header>
      <div className="account-card">{children}</div>
    </section>
  );
}

/** Uma opção do cartão: nome e situação de um lado, ação do outro. */
export function AccountRow({
  title,
  badge,
  description,
  action,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  description: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="account-row">
      <div className="account-row-main">
        <div className="account-row-text">
          <h3>
            {title}
            {badge}
          </h3>
          <p>{description}</p>
        </div>
        {action && <div className="account-actions">{action}</div>}
      </div>
      {children}
    </div>
  );
}
