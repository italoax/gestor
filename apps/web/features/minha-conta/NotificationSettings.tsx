import { useEffect, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { AccountRow } from './AccountSection.tsx';

const labels = {
  loading: 'Verificando…',
  unsupported: 'Indisponível',
  denied: 'Bloqueadas',
  subscribed: 'Ativadas',
  available: 'Desativadas',
};

export function NotificationSettings() {
  const [push, setPush] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (cancelled) return;
      if (!window.pushStatus) {
        timer = setTimeout(() => {
          void refresh();
        }, 100);
        return;
      }
      try {
        const state = await window.pushStatus();
        if (!cancelled) setPush(state);
      } catch {
        if (!cancelled) setPush('unsupported');
      }
    }
    void refresh();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const action =
        push === 'subscribed' ? window.pushUnsubscribe : window.pushSubscribe;
      if (!action || !(await action()))
        throw new Error(
          'Não foi possível atualizar as notificações. Tente novamente.',
        );
      setPush(await window.pushStatus());
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountRow
      title="Neste aparelho"
      badge={
        <span
          className={`badge ${push === 'subscribed' ? 'badge-green' : 'badge-muted'}`}
          role="status"
        >
          {labels[push]}
        </span>
      }
      description={
        push === 'denied'
          ? 'O navegador está bloqueando os avisos. Libere as notificações deste site nas configurações dele.'
          : push === 'unsupported'
            ? 'Este navegador não recebe avisos. No iPhone, instale o painel na tela de início.'
            : 'Pagamentos recebidos, status publicados ou com falha, problemas nos envios e créditos acabando.'
      }
      action={
        (push === 'available' || push === 'subscribed') && (
          <button
            className={`btn ${push === 'subscribed' ? 'btn-muted' : 'btn-primary'}`}
            type="button"
            disabled={busy}
            onClick={toggle}
          >
            {busy
              ? 'Aguarde…'
              : push === 'subscribed'
                ? 'Desativar'
                : 'Ativar'}
          </button>
        )
      }
    >
      {error && (
        <PanelNotice inline error>
          {error}
        </PanelNotice>
      )}
    </AccountRow>
  );
}
