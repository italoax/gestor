'use client';
import { useCallback, useId, useRef, useState } from 'react';
import { Icon } from './primitives.tsx';
import { fieldErrorsEvent } from '../../lib/browser/field-validation.ts';

export type DialogTab = {
  id: string;
  label: React.ReactNode;
  icon?: string;
  badge?: React.ReactNode;
};

// Abas para diálogos longos. Os painéis ficam montados (apenas ocultos), então
// todos os campos continuam no formulário. Se a validação barrar um campo de
// outra aba, a aba dele abre; cada aba mostra quantos campos faltam corrigir.
// O aviso de cada campo vem de lib/browser/field-validation.ts.
export function useDialogTabs(tabs: DialogTab[]) {
  const [active, setActive] = useState(tabs[0].id);
  const [errors, setErrors] = useState<Record<string, number>>({});
  const baseId = useId();
  const reporting = useRef(false);

  const formRef = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    const count = () => {
      const next: Record<string, number> = {};
      form.querySelectorAll('[data-field-invalid]').forEach((field) => {
        const id = field.closest<HTMLElement>('[data-dialog-panel]')?.dataset
          .dialogPanel;
        if (id) next[id] = (next[id] || 0) + 1;
      });
      setErrors(next);
    };
    const onInvalid = (event: Event) => {
      // Vale o primeiro campo inválido de cada tentativa de envio.
      if (reporting.current) return;
      reporting.current = true;
      setTimeout(() => (reporting.current = false));
      const panel = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-dialog-panel]',
      );
      if (panel?.hidden) setActive(panel.dataset.dialogPanel);
    };
    form.addEventListener('invalid', onInvalid, true);
    form.addEventListener(fieldErrorsEvent, count);
    return () => {
      form.removeEventListener('invalid', onInvalid, true);
      form.removeEventListener(fieldErrorsEvent, count);
    };
  }, []);

  const tabId = (id: string) => `${baseId}-tab-${id}`;
  const panelId = (id: string) => `${baseId}-panel-${id}`;
  const panel = (id: string) => ({
    id: panelId(id),
    role: 'tabpanel',
    'aria-labelledby': tabId(id),
    hidden: active !== id,
    'data-dialog-panel': id,
  });

  return { tabs, active, setActive, errors, formRef, panel, tabId, panelId };
}

export function DialogTabList({
  state,
  label,
}: {
  state: ReturnType<typeof useDialogTabs>;
  label: string;
}) {
  const { tabs, active, setActive, errors, tabId, panelId } = state;
  function move(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setActive(tabs[next].id);
    document.getElementById(tabId(tabs[next].id))?.focus();
  }
  return (
    <div
      className="modal-tabs dialog-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={move}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={tabId(tab.id)}
          type="button"
          role="tab"
          className={`tab-btn ${active === tab.id ? 'active' : ''}`}
          aria-selected={active === tab.id}
          aria-controls={panelId(tab.id)}
          tabIndex={active === tab.id ? 0 : -1}
          onClick={() => setActive(tab.id)}
        >
          {tab.icon && <Icon name={tab.icon} />}
          <span>{tab.label}</span>
          {errors[tab.id] ? (
            <span
              className="dialog-tab-badge is-error"
              title={
                errors[tab.id] > 1
                  ? `${errors[tab.id]} campos para corrigir`
                  : '1 campo para corrigir'
              }
            >
              {errors[tab.id]}
            </span>
          ) : (
            tab.badge != null && (
              <span className="dialog-tab-badge">{tab.badge}</span>
            )
          )}
        </button>
      ))}
    </div>
  );
}
