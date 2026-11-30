/** The mobile drawer owns focus only while it is open. Desktop keeps normal navigation. */
export function initMobileSidebar(shell: HTMLElement | null, signal: AbortSignal) {
  const sidebar = shell?.querySelector<HTMLElement>('[data-sidebar]');
  if (!shell || !sidebar) return () => {};
  const media = window.matchMedia('(max-width: 900px)');
  const buttons = shell.querySelectorAll<HTMLElement>('[data-sidebar-mobile]');
  const background = shell.querySelectorAll<HTMLElement>('.app-main, .mobile-dock, .panel-skip-link');
  const previousInert = new Map<HTMLElement, boolean>();
  let open = false;
  let opener: HTMLElement | null = null;
  const focusables = () => Array.from(sidebar.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
  )).filter((element) => !element.closest('[inert], [hidden]') && element.getClientRects().length > 0);

  function setOpen(next: boolean, restoreFocus = false) {
    open = next && media.matches;
    shell!.classList.toggle('sidebar-open', open);
    buttons.forEach((button) => {
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    if (open) {
      sidebar!.inert = false;
      sidebar!.removeAttribute('aria-hidden');
      sidebar!.setAttribute('role', 'dialog');
      sidebar!.setAttribute('aria-modal', 'true');
      sidebar!.setAttribute('aria-label', 'Menu principal');
      (focusables()[0] || sidebar)!.focus();
      background.forEach((element) => {
        if (!previousInert.has(element)) previousInert.set(element, element.inert);
        element.inert = true;
      });
    } else {
      previousInert.forEach((inert, element) => { element.inert = inert; });
      previousInert.clear();
      // Move focus before hiding the drawer, including when navigation closes it.
      if (restoreFocus && opener?.isConnected && media.matches) opener.focus();
      else if (media.matches && sidebar!.contains(document.activeElement))
        shell!.querySelector<HTMLElement>('#panel-main')?.focus();
      sidebar!.inert = media.matches;
      if (media.matches) sidebar!.setAttribute('aria-hidden', 'true');
      else sidebar!.removeAttribute('aria-hidden');
      sidebar!.removeAttribute('role');
      sidebar!.removeAttribute('aria-modal');
      sidebar!.removeAttribute('aria-label');
    }
  }
  buttons.forEach((button) => button.addEventListener('click', () => {
    opener = button;
    setOpen(!open, true);
  }, { signal }));
  shell.querySelectorAll('[data-sidebar-close], [data-sidebar-backdrop]').forEach((button) =>
    button.addEventListener('click', () => setOpen(false, true), { signal }));
  document.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false, true);
    } else if (event.key === 'Tab') {
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) { event.preventDefault(); sidebar!.focus(); }
      else if (event.shiftKey && (document.activeElement === first || !sidebar!.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebar!.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
  }, { signal, capture: true });
  media.addEventListener('change', () => setOpen(false), { signal });
  signal.addEventListener('abort', () => {
    setOpen(false);
    sidebar.inert = false;
    sidebar.removeAttribute('aria-hidden');
  }, { once: true });
  setOpen(false);
  return () => setOpen(false);
}
