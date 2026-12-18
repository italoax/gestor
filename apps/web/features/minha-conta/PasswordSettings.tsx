import { useEffect, useRef, useState } from 'react';
import { CsrfInput } from '../../components/ui/primitives.tsx';
import { useConfirmedSubmit } from '../../components/ui/IdentityConfirmation.tsx';
import { AccountRow } from './AccountSection.tsx';

function PasswordForm({
  account,
  token,
  onClose,
}: {
  account: any;
  token: string;
  onClose: () => void;
}) {
  const submit = useConfirmedSubmit();
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const confirmation = useRef<HTMLInputElement>(null);
  useEffect(() => {
    confirmation.current?.setCustomValidity(
      repeated && repeated !== password ? 'As senhas não são iguais.' : '',
    );
  }, [password, repeated]);
  // Senha trocada: o formulário fecha e o que foi digitado some da tela.
  useEffect(() => {
    const element = form.current;
    element?.addEventListener('gestor:submit-success', onClose);
    return () => element?.removeEventListener('gestor:submit-success', onClose);
  }, [onClose]);
  return (
    <form
      ref={form}
      method="post"
      action="/minha-conta"
      className="account-expanded"
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="name" value={account.name || ''} />
      <div className="account-fields">
        <label className="field">
          Nova senha
          <input
            className="input"
            type="password"
            name="password"
            minLength={15}
            maxLength={72}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            autoFocus
          />
          <small>Pelo menos 15 caracteres. Uma frase funciona bem.</small>
        </label>
        <label className="field">
          Repita a nova senha
          <input
            ref={confirmation}
            className="input"
            type="password"
            name="password_confirm"
            autoComplete="new-password"
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
            required
          />
        </label>
      </div>
      <div className="account-actions">
        <button className="btn btn-muted" type="button" onClick={onClose}>
          Cancelar
        </button>
        <button className="btn btn-primary" type="submit">
          Salvar senha
        </button>
      </div>
    </form>
  );
}

export function PasswordSettings({
  account,
  token,
}: {
  account: any;
  token: string;
}) {
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  return (
    <AccountRow
      title="Senha"
      description="Ao trocar, os outros aparelhos precisam entrar de novo."
      action={
        !open && (
          <button
            className="btn btn-muted"
            type="button"
            onClick={() => setOpen(true)}
          >
            Trocar senha
          </button>
        )
      }
    >
      {open && <PasswordForm account={account} token={token} onClose={close} />}
    </AccountRow>
  );
}
