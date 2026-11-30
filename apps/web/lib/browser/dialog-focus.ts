/** Menus hide their items on activation; the visible menu button owns the return path. */
export function captureDialogReturnFocus(element: Element | null = document.activeElement) {
  if (!(element instanceof HTMLElement) || element === document.body || element === document.documentElement)
    return null;
  return element.closest('.cli-menu')?.querySelector<HTMLElement>('.cli-menu-btn') || element;
}

function canReceiveFocus(element: HTMLElement | null): element is HTMLElement {
  return Boolean(element?.isConnected && !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    !element.matches(':disabled') && element.getClientRects().length &&
    getComputedStyle(element).visibility !== 'hidden');
}

export function restoreDialogReturnFocus(
  target: HTMLElement | null,
  fallback = document.querySelector<HTMLElement>('#panel-main'),
) {
  const next = canReceiveFocus(target) ? target : canReceiveFocus(fallback) ? fallback : null;
  next?.focus({ preventScroll: true });
}
