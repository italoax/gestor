// Estilo próprio e inline: o Next embute esta página no payload de todas as
// rotas, e um <link rel="stylesheet"> aqui fazia cada página pública
// pré-carregar o CSS inteiro do painel sem usar.
const notFoundStyle = `
.not-found{--nf-bg:#14161b;--nf-surface:#1d2027;--nf-border:#2c313b;--nf-text:#f1f3f8;--nf-muted:#a4acba;--nf-primary:#7b3596;
  min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--nf-bg);color:var(--nf-text);
  font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
:root[data-theme='light'] .not-found{--nf-bg:#f3f4f8;--nf-surface:#fff;--nf-border:#e2e5ec;--nf-text:#171f2d;--nf-muted:#5b6577;--nf-primary:#783393}
.not-found-card{max-width:440px;padding:32px 28px;border:1px solid var(--nf-border);border-radius:18px;background:var(--nf-surface);text-align:center}
.not-found-card h1{margin:0 0 10px;font-size:1.35rem;line-height:1.3}
.not-found-card p{margin:0 0 22px;color:var(--nf-muted);line-height:1.6}
.not-found-card a{display:inline-block;padding:11px 20px;border-radius:12px;background:var(--nf-primary);color:#fff;font-weight:600;text-decoration:none}
.not-found-card a:focus-visible{outline:3px solid var(--nf-muted);outline-offset:3px}
`;

export default function NotFound() {
  return (
    <main className="not-found">
      <style>{notFoundStyle}</style>
      <div className="not-found-card">
        <h1>Página ou link indisponível</h1>
        <p>
          Confira o endereço. Se for um link de acesso ou pagamento, solicite um
          novo link ao responsável.
        </p>
        <a href="/">Ir para o início</a>
      </div>
    </main>
  );
}
