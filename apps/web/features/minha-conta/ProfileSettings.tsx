import { CsrfInput } from '../../components/ui/primitives.tsx';

export function ProfileSettings({
  account,
  token,
}: {
  account: any;
  token: string;
}) {
  return (
    <form method="post" action="/minha-conta" className="account-form">
      <CsrfInput token={token} />
      <div className="account-fields">
        <label className="field account-wide">
          Nome
          <input
            className="input"
            name="name"
            defaultValue={account.name || ''}
            maxLength={120}
            autoComplete="name"
            required
          />
        </label>
        <dl className="account-facts">
          <div>
            <dt>Usuário</dt>
            <dd>{account.username}</dd>
          </div>
          <div>
            <dt>E-mail de recuperação</dt>
            <dd>
              {account.email || (
                <span className="account-missing">
                  Nenhum. Sem ele não dá para recuperar a senha.
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>
      <footer className="account-form-footer">
        <button className="btn btn-primary" type="submit">
          Salvar nome
        </button>
      </footer>
    </form>
  );
}
