import { CsrfInput } from '../../components/ui/primitives.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { AccountRow } from './AccountSection.tsx';

export function SessionSettings({ token }: { token: string }) {
  const submit = useNativeSubmit(
    'Sair da conta em todos os aparelhos? Você também sai deste e precisa entrar de novo.',
  );
  return (
    <AccountRow
      title="Acessos abertos"
      description="Sai da conta em todos os aparelhos, inclusive neste."
      action={
        <form
          method="post"
          action="/minha-conta/sessoes/revogar"
          onSubmit={submit}
        >
          <CsrfInput token={token} />
          <button className="btn account-danger" type="submit">
            Sair de todos
          </button>
        </form>
      }
    />
  );
}
