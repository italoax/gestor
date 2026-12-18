import { useState } from 'react';
import { CsrfInput } from '../../components/ui/primitives.tsx';
import { useConfirmedSubmit } from '../../components/ui/IdentityConfirmation.tsx';

const types = ['Celular', 'CPF', 'CNPJ', 'Email', 'Aleatória'];

export function PixSettings({
  account,
  token,
}: {
  account: any;
  token: string;
}) {
  const submit = useConfirmedSubmit();
  const [pix, setPix] = useState({
    key: account.pixChave || '',
    name: account.pixNome || '',
    type: account.pixTipo || '',
  });
  const incomplete = pix.key.trim() && !(pix.name.trim() && pix.type);
  return (
    <form
      method="post"
      action="/minha-conta/pix"
      className="account-form"
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <div className="account-fields">
        <label className="field account-wide">
          Chave Pix
          <input
            className="input"
            name="pix_chave"
            value={pix.key}
            onChange={(event) => setPix({ ...pix, key: event.target.value })}
            placeholder="E-mail, CPF/CNPJ, celular ou chave aleatória"
            autoComplete="off"
          />
        </label>
        <label className="field">
          Nome do recebedor
          <input
            className="input"
            name="pix_nome"
            value={pix.name}
            onChange={(event) => setPix({ ...pix, name: event.target.value })}
            placeholder="Como aparece no banco"
            autoComplete="off"
          />
        </label>
        <label className="field">
          Tipo da chave
          <select
            className="input"
            name="pix_tipo"
            value={pix.type}
            onChange={(event) => setPix({ ...pix, type: event.target.value })}
          >
            <option value="">Escolha o tipo</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {type === 'Email' ? 'E-mail' : type}
              </option>
            ))}
          </select>
        </label>
        {incomplete && (
          <p className="account-warning account-wide" role="status">
            Preencha também o nome e o tipo: sem eles a cobrança Pix não é
            enviada.
          </p>
        )}
        {pix.key.trim() && (
          <div className="account-preview account-wide">
            <span>Como o cliente recebe</span>
            <pre>
              {pix.name && <strong>{pix.name + '\n'}</strong>}
              {pix.type && `${pix.type}: `}
              {pix.key}
            </pre>
          </div>
        )}
      </div>
      <dl className="account-variables">
        <div>
          <dt>
            <code>{'{cobranca_pix}'}</code>
          </dt>
          <dd>Cobrança com o valor do cliente. Não aceita anexo.</dd>
        </div>
        <div>
          <dt>
            <code>{'{pix_bloco}'}</code>
          </dt>
          <dd>Nome, tipo e chave, como na prévia.</dd>
        </div>
        <div>
          <dt>
            <code>{'{pix}'}</code>
          </dt>
          <dd>Só a chave.</dd>
        </div>
      </dl>
      <footer className="account-form-footer">
        <p>
          Quer que o pagamento seja confirmado sozinho? Use a{' '}
          <a href="/integracao-pagamento">Integração de pagamento</a>.
        </p>
        <button className="btn btn-primary" type="submit">
          Salvar Pix
        </button>
      </footer>
    </form>
  );
}
