import { installTheme } from '../../../../shared/theme.ts';
import { initPasswordField } from './password-field.ts';
import { initModals } from './modals.ts';
import { initPhoneFields } from './phone-fields.ts';
import { initDateFields } from './date-fields.ts';
import { initFieldValidation } from './field-validation.ts';
import { initClientAccess } from '../../features/clientes/clientAccess.ts';
import { initWhatsappMessages } from '../../features/clientes/clientMessages.ts';
import { initPanelShell } from './panel-shell.ts';
function initPanelPage() {
  const setIconLabel = (element, name, label = '') => {
    const template = document.querySelector(
      'template[data-ui-icon="' + name + '"]',
    ) as HTMLTemplateElement;
    element.replaceChildren();
    if (template) element.append(template.content.cloneNode(true));
    else {
      const source = document.querySelector(
        '[data-ui-icon-source="' + name + '"] svg',
      ) as HTMLElement;
      if (source) element.append(source.cloneNode(true));
    }
    if (label) element.append(document.createTextNode(' ' + label));
  };
  // A navegação React reinicializa os controles compartilhados da página.
  // Abortar os eventos anteriores evita acumular listeners no documento.
  window.__gestorAbort?.abort();
  const lifecycle = new AbortController();
  window.__gestorAbort = lifecycle;
  document.querySelectorAll<HTMLElement>('[data-password-field]')
    .forEach((field) => initPasswordField(field, lifecycle.signal));
  const on = (
    target: EventTarget,
    type: string,
    handler: (event: any) => void,
    opts?: AddEventListenerOptions | boolean,
  ) => {
    target.addEventListener(type, handler, {
      ...(typeof opts === 'boolean' ? { capture: opts } : opts),
      signal: lifecycle.signal,
    });
  };

  const accountForm = document.querySelector<HTMLFormElement>(
    '[data-account-profile-form]',
  );
  if (accountForm) {
    // Enter nos dados do perfil deve salvar, sem acionar as ações de segurança.
    on(accountForm, 'keydown', (event: KeyboardEvent) => {
      if (
        event.key !== 'Enter' ||
        event.isComposing ||
        !(event.target instanceof HTMLInputElement)
      )
        return;
      const save = accountForm.querySelector<HTMLButtonElement>(
        '[data-account-save]',
      );
      if (save) {
        event.preventDefault();
        accountForm.requestSubmit(save);
      }
    });
  }

  const {
    setModalState,
    getTopOpenModal,
    focusableSelector,
    syncModalUiState,
  } = initModals({ on });

  initClientAccess({ on, setModalState });
  const phone = initPhoneFields({ on });

  const { setDateInputValue } = initDateFields({ setIconLabel, on });
  initFieldValidation({ on });

  on(document, 'click', (event) => {
    const btn = (event.target as HTMLElement).closest(
      '[data-open-modal]',
    ) as HTMLInputElement;
    if (!btn) return;
    event.preventDefault();
    const id = btn.getAttribute('data-open-modal');
    const modal = document.getElementById(id) as HTMLElement;
    if (modal) {
      const triggerSelector = '[data-open-modal="' + id + '"]';
      setModalState(modal, true, triggerSelector);
    }
  });

  (
    document.querySelectorAll(
      '[data-close-modal]',
    ) as NodeListOf<HTMLInputElement>
  ).forEach((btn) => {
    on(btn, 'click', () => {
      const overlay = btn.closest('.modal-overlay') as HTMLElement;
      if (overlay) setModalState(overlay, false);
    });
  });

  (
    document.querySelectorAll('.modal-overlay') as NodeListOf<HTMLElement>
  ).forEach((overlay) => {
    let pointerStartedOnBackdrop = false;
    on(overlay, 'pointerdown', (e) => {
      pointerStartedOnBackdrop = (e.target as HTMLElement) === overlay;
    });
    on(overlay, 'click', (e) => {
      if ((e.target as HTMLElement) === overlay && pointerStartedOnBackdrop) {
        setModalState(overlay, false);
      }
      pointerStartedOnBackdrop = false;
    });
  });

  on(document, 'keydown', (e) => {
    const topModal = getTopOpenModal();
    if (!topModal) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      setModalState(topModal, false);
      return;
    }

    if (e.key !== 'Tab') return;
    const focusableEls = Array.from(
      topModal.querySelectorAll(focusableSelector) as NodeListOf<HTMLElement>,
    ).filter((el) => el.offsetParent !== null && !el.hasAttribute('disabled'));
    if (!focusableEls.length) {
      e.preventDefault();
      return;
    }

    const first = focusableEls[0];
    const last = focusableEls[focusableEls.length - 1];
    const active = document.activeElement;

    if (e.shiftKey) {
      if (active === first || !topModal.contains(active)) {
        e.preventDefault();
        last.focus();
      }
      return;
    }

    if (active === last || !topModal.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  });

  syncModalUiState();

  window.gestorClientFieldTools = { ...phone, setDateInputValue };

  initWhatsappMessages({ setModalState, on });
  return lifecycle;
}

// Chamado pelo efeito React após a montagem, sem executar no servidor.
export function initPanelRuntime() {
  installTheme();
  const lifecycle = initPanelPage();
  initPanelShell();
  return () => {
    document.dispatchEvent(new Event('gestor:before-swap'));
    lifecycle.abort();
    if (window.__gestorAbort === lifecycle) delete window.__gestorAbort;
    document.body.classList.remove('modal-open');
    document.documentElement.classList.remove('modal-open');
  };
}
