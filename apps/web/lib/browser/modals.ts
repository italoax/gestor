import { captureDialogReturnFocus, restoreDialogReturnFocus } from './dialog-focus.ts';

export function initModals({ on }) {
  const focusableSelector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let modalStack = Array.from(
    document.querySelectorAll('.modal-overlay.open') as NodeListOf<HTMLElement>,
  );
  const getOpenModals = () =>
    Array.from(
      document.querySelectorAll(
        '.modal-overlay.open',
      ) as NodeListOf<HTMLElement>,
    );
  const getTopOpenModal = () => {
    modalStack = modalStack.filter(
      (modal) => modal.isConnected && modal.classList.contains('open'),
    );
    getOpenModals().forEach((modal) => {
      if (!modalStack.includes(modal)) modalStack.push(modal);
    });
    return modalStack[modalStack.length - 1] || null;
  };
  // Mantém os modais dentro da área visível: com o teclado aberto, ela é menor
  // que a tela. Vale para os modais antigos e para os <dialog> nativos.
  const anyModalOpen = () =>
    getOpenModals().length > 0 || Boolean(document.querySelector('dialog[open]'));
  const syncModalViewport = () => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    if (anyModalOpen() && viewport && viewport.scale === 1) {
      const hidden = Math.max(
        0,
        root.clientHeight - viewport.height - viewport.offsetTop,
      );
      root.style.setProperty('--modal-viewport-height', viewport.height + 'px');
      root.style.setProperty('--modal-viewport-top', viewport.offsetTop + 'px');
      root.style.setProperty('--modal-viewport-bottom', hidden + 'px');
      root.classList.toggle('keyboard-open', hidden > 120);
    } else {
      root.style.removeProperty('--modal-viewport-height');
      root.style.removeProperty('--modal-viewport-top');
      root.style.removeProperty('--modal-viewport-bottom');
      root.classList.remove('keyboard-open');
    }
  };
  // Depois que o modal encolhe para caber acima do teclado, o campo em edição
  // pode ter ficado fora do trecho visível do conteúdo.
  const keepFocusedFieldVisible = () => {
    const field = document.activeElement as HTMLElement | null;
    if (
      field?.matches('input, select, textarea, [contenteditable="true"]') &&
      field.closest('dialog[open], .modal-overlay.open')
    )
      requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }));
  };
  if (window.visualViewport) {
    on(window.visualViewport, 'resize', () => {
      syncModalViewport();
      keepFocusedFieldVisible();
    });
    on(window.visualViewport, 'scroll', syncModalViewport);
    // Um <dialog> aberto com o teclado já visível também precisa das medidas.
    on(document, 'focusin', syncModalViewport);
  }
  const syncModalUiState = () => {
    const hasOpenModal = getOpenModals().length > 0;
    document.body.classList.toggle('modal-open', hasOpenModal);
    document.documentElement.classList.toggle('modal-open', hasOpenModal);
    const topModal = getTopOpenModal();
    (
      document.querySelectorAll('.modal-overlay') as NodeListOf<HTMLElement>
    ).forEach((overlay) => {
      const isOpen = overlay.classList.contains('open');
      const isTop = overlay === topModal;
      overlay.setAttribute('aria-hidden', isTop ? 'false' : 'true');
      overlay.style.zIndex = isOpen
        ? String(2000 + modalStack.indexOf(overlay))
        : '';
      if (isTop) {
        overlay.removeAttribute('inert');
      } else {
        overlay.setAttribute('inert', '');
      }
    });
    syncModalViewport();
  };

  (
    document.querySelectorAll('.modal-overlay') as NodeListOf<HTMLElement>
  ).forEach((overlay, index) => {
    const dialog = overlay.querySelector('.modal') as HTMLElement;
    if (!dialog) return;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('tabindex', '-1');
    const heading = dialog.querySelector('.modal-header h3') as HTMLElement;
    if (heading) {
      if (!heading.id)
        heading.id = (overlay.id || 'dialog-' + index) + '-heading';
      dialog.setAttribute('aria-labelledby', heading.id);
    }
  });

  const setModalState = (modal, isOpen, triggerSelector = null) => {
    if (!modal || (!isOpen && !modal.classList.contains('open'))) return;
    if (isOpen) {
      const wasOpen = modal.classList.contains('open');
      modalStack = modalStack.filter((item) => item !== modal);
      modalStack.push(modal);
      if (!wasOpen) {
        const active = document.activeElement;
        const trigger = triggerSelector && !active?.matches(triggerSelector)
          ? document.querySelector(triggerSelector)
          : active;
        modal._lastFocusedEl = captureDialogReturnFocus(trigger);
        delete modal.dataset.lastTrigger;
      }
      // Fecha o teclado da pesquisa antes de transferir o foco ao modal.
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement.matches('[data-search-input]')
      ) {
        (document.activeElement as HTMLElement).blur();
      }
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      modal.removeAttribute('inert');
      syncModalUiState();
      const body = modal.querySelector('.modal-body') as HTMLElement;
      if (body && !wasOpen) body.scrollTop = 0;
      const focusable =
        Array.from(
          modal.querySelectorAll(focusableSelector) as NodeListOf<HTMLElement>,
        ).find((el) => el.offsetParent !== null) ||
        (modal.querySelector('.modal') as HTMLElement);
      if (focusable) focusable.focus({ preventScroll: true });
    } else {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      modal.setAttribute('inert', '');
      syncModalUiState();
      if (modal.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
      const remainingModal = getTopOpenModal();
      if (remainingModal) {
        const previous = modal._lastFocusedEl;
        const target =
          previous && remainingModal.contains(previous)
            ? previous
            : (remainingModal.querySelector(focusableSelector) as HTMLElement);
        restoreDialogReturnFocus(target, remainingModal.querySelector('.modal'));
      } else {
        restoreDialogReturnFocus(modal._lastFocusedEl);
        modal._lastFocusedEl = null;
      }
    }
  };

  window.gestorSetModalState = setModalState;

  return {
    setModalState,
    getTopOpenModal,
    focusableSelector,
    syncModalUiState,
  };
}
