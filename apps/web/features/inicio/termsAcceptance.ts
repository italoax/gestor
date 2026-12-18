import { randomUUID } from '../../lib/browser/random-uuid.ts';

export function initTermsAcceptance() {
  const container = document.querySelector<HTMLElement>(
    '[data-terms-acceptance]',
  );
  const error = document.getElementById('accept-terms-error');
  const status = document.getElementById('accept-terms-status');
  const acceptButton = document.querySelector<HTMLButtonElement>(
    '[data-terms-accept]',
  );
  const dismissButton = document.querySelector<HTMLButtonElement>(
    '[data-terms-dismiss]',
  );
  if (
    !container ||
    !error ||
    !status ||
    !acceptButton ||
    !dismissButton
  )
    return;
  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };

  type Receipt = { acceptanceId: string; acceptedAt: string };
  type Selection = { id: string; receipt?: Receipt; pending?: Promise<void> };
  type Decision = 'accepted' | 'refused';
  const preferenceKey = 'ixstreaming:terms-choice';
  let selection: Selection | undefined;

  const readDecision = (): Decision | undefined => {
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey) || 'null');
      if (
        saved &&
        (saved.decision === 'accepted' || saved.decision === 'refused') &&
        saved.termsVersion === container.dataset.termsVersion &&
        saved.privacyVersion === container.dataset.privacyVersion
      )
        return saved.decision;
    } catch {
      // A navegação continua disponível quando o armazenamento está bloqueado.
    }
    return undefined;
  };

  const rememberDecision = (decision: Decision) => {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({
        decision,
        termsVersion: container.dataset.termsVersion,
        privacyVersion: container.dataset.privacyVersion,
      }));
    } catch {
      // A decisão continua válida nesta página mesmo sem armazenamento local.
    }
  };

  const updateAcceptButton = () => {
    acceptButton.disabled = Boolean(selection?.pending);
    acceptButton.textContent = selection?.pending ? 'Aceitando…' : 'Aceitar';
  };

  const updateBannerSpace = () => {
    if (container.hidden) return;
    document.body.style.setProperty(
      '--terms-acceptance-height',
      `${Math.ceil(container.getBoundingClientRect().height)}px`,
    );
  };
  const resizeObserver = new ResizeObserver(updateBannerSpace);
  resizeObserver.observe(container);

  const openAcceptance = () => {
    container.hidden = false;
    document.body.classList.add('terms-acceptance-visible');
    updateBannerSpace();
  };

  const closeAcceptance = () => {
    container.hidden = true;
    document.body.classList.remove('terms-acceptance-visible');
    document.body.style.removeProperty('--terms-acceptance-height');
  };

  const showError = (message: string) => {
    error.textContent = message;
    error.hidden = false;
    status.textContent = '';
  };

  const save = (attempt: Selection) => {
    if (attempt.receipt) return Promise.resolve();
    if (attempt.pending) return attempt.pending;
    error.hidden = true;
    status.textContent = 'Registrando seu aceite…';
    container.setAttribute('aria-busy', 'true');
    acceptButton.disabled = true;
    acceptButton.textContent = 'Aceitando…';
    attempt.pending = (async () => {
      try {
        const bootstrap = await fetch('/api/termos/aceite', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.any([lifecycle.signal, AbortSignal.timeout(15000)]),
        });
        if (!bootstrap.ok)
          throw new Error(
            'Não foi possível preparar o registro. Tente novamente.',
          );
        const info = await bootstrap.json();
        if (
          typeof info.csrfToken !== 'string' ||
          !/^[a-f0-9]{64}$/i.test(info.csrfToken)
        )
          throw new Error(
            'Não foi possível confirmar sua sessão. Tente novamente.',
          );
        if (
          info.termsVersion !== container.dataset.termsVersion ||
          info.privacyVersion !== container.dataset.privacyVersion
        )
          throw new Error(
            'Os documentos foram atualizados. Recarregue a página e leia a versão atual antes de aceitar.',
          );
        const response = await fetch('/api/termos/aceite', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'x-csrf-token': info.csrfToken,
          },
          body: JSON.stringify({
            accepted: true,
            requestId: attempt.id,
            termsVersion: container.dataset.termsVersion,
            privacyVersion: container.dataset.privacyVersion,
          }),
          signal: AbortSignal.any([lifecycle.signal, AbortSignal.timeout(15000)]),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.ok !== true) {
          throw new Error(
            data?.error ||
              'Não foi possível registrar seu aceite. Tente novamente antes de continuar.',
          );
        }
        if (
          data.acceptanceId !== attempt.id ||
          typeof data.acceptedAt !== 'string' ||
          !Number.isFinite(Date.parse(data.acceptedAt))
        )
          throw new Error(
            'O registro do aceite não foi confirmado. Tente novamente.',
          );
        attempt.receipt = {
          acceptanceId: data.acceptanceId,
          acceptedAt: data.acceptedAt,
        };
        if (selection === attempt) {
          status.textContent =
            'Aceite registrado. Você pode continuar a navegação.';
        }
      } catch (failure) {
        if (selection === attempt) {
          showError(
            failure instanceof Error &&
              !(failure instanceof TypeError) &&
              failure.name !== 'TimeoutError'
              ? failure.message
              : 'Não foi possível registrar seu aceite. Tente novamente.',
          );
        }
      } finally {
        attempt.pending = undefined;
        if (selection === attempt) {
          container.removeAttribute('aria-busy');
          updateAcceptButton();
        }
      }
    })();
    return attempt.pending;
  };

  const dismissAcceptance = () => {
    error.hidden = true;
    status.textContent = '';
    container.removeAttribute('aria-busy');
    selection = undefined;
    rememberDecision('refused');
    updateAcceptButton();
    closeAcceptance();
  };
  dismissButton.addEventListener('click', dismissAcceptance, options);
  for (const control of document.querySelectorAll('[data-open-terms]')) {
    control.addEventListener('click', () => {
      openAcceptance();
      acceptButton.focus({ preventScroll: true });
    }, options);
  }
  acceptButton.addEventListener('click', async () => {
    if (selection?.pending) return;
    const current = selection ??= { id: randomUUID() };
    await save(current);
    if (selection === current && current.receipt) {
      rememberDecision('accepted');
      closeAcceptance();
    }
  }, options);

  window.addEventListener('storage', (event) => {
    if (event.key !== preferenceKey && event.key !== null) return;
    selection = undefined;
    error.hidden = true;
    status.textContent = '';
    container.removeAttribute('aria-busy');
    updateAcceptButton();
    if (readDecision()) closeAcceptance();
    else openAcceptance();
  }, options);

  updateAcceptButton();
  if (!readDecision()) openAcceptance();
  else closeAcceptance();
  return () => {
    selection = undefined;
    lifecycle.abort();
    resizeObserver.disconnect();
    document.body.classList.remove('terms-acceptance-visible');
    document.body.style.removeProperty('--terms-acceptance-height');
  };
}
