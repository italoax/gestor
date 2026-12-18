'use client';
import { useEffect, type RefObject } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';

/** Ícones do painel usam o mesmo traço e as mesmas cores dos ícones existentes. */
export function DashboardIcon({ name }: { name: string }) {
  return (
    <span className="dash-motion-icon" data-dash-icon={name} aria-hidden="true">
      {['money', 'growth', 'decline', 'chart'].includes(name) ? (
        <svg
          className="ui-icon"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {name === 'money' && (
            <>
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <circle cx="12" cy="12" r="3" />
              <path d="M6 9h.01M18 15h.01" />
            </>
          )}
          {name === 'growth' && (
            <>
              <path d="m3 17 6-6 4 4 8-9" />
              <path d="M15 6h6v6" />
            </>
          )}
          {name === 'decline' && (
            <>
              <path d="m3 7 6 6 4-4 8 9" />
              <path d="M15 18h6v-6" />
            </>
          )}
          {name === 'chart' && (
            <>
              <path d="M3 3v18h18" />
              <path className="dash-icon-bar" d="M7 16v-5" />
              <path className="dash-icon-bar" d="M12 16V7" />
              <path className="dash-icon-bar" d="M17 16V4" />
            </>
          )}
        </svg>
      ) : (
        <Icon name={name} />
      )}
    </span>
  );
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Conta do zero até o valor exibido, preservando prefixo, sufixo e formato
 * pt-BR (R$ 1.234,56, 87, 12%). Ao terminar, o texto volta exatamente ao
 * original; se o React trocar o texto no meio, a contagem para.
 */
function countUp(element: HTMLElement, delay: number, running: Set<() => void>) {
  const node = Array.from(element.childNodes).find(
    (child): child is Text =>
      child.nodeType === Node.TEXT_NODE && /\d/.test(child.nodeValue || ''),
  );
  if (!node) return;
  const original = node.nodeValue || '';
  const match = original.match(/\d[\d.]*(?:,\d+)?/);
  if (!match || match.index === undefined) return;
  const raw = match[0];
  const decimals = raw.includes(',') ? raw.split(',')[1].length : 0;
  const target = Number(raw.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(target) || target === 0) return;
  const format = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: raw.includes('.'),
  });
  const before = original.slice(0, match.index);
  const after = original.slice(match.index + raw.length);
  const duration = Math.min(500, 300 + String(Math.round(target)).length * 40);
  let written = `${before}${format.format(0)}${after}`;
  node.nodeValue = written;
  let frame = 0;
  const start = performance.now() + delay;
  const finish = () => {
    cancelAnimationFrame(frame);
    running.delete(finish);
    if (node.nodeValue === written) node.nodeValue = original;
  };
  const step = (now: number) => {
    if (node.nodeValue !== written) return finish();
    const progress = Math.min(1, Math.max(0, (now - start) / duration));
    if (progress >= 1) return finish();
    written = `${before}${format.format(target * easeOut(progress))}${after}`;
    node.nodeValue = written;
    frame = requestAnimationFrame(step);
  };
  running.add(finish);
  frame = requestAnimationFrame(step);
}

// A apresentação roda só na primeira abertura; ao voltar para o dashboard,
// números e gráficos já aparecem prontos.
let presented = false;

/** Entradas por visibilidade; os números contam até o valor real. */
export function useDashboardMotion(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const counting = new Set<() => void>();
    let observer: IntersectionObserver | undefined;
    let bellAnimation: Animation | undefined;
    const badge = document.querySelector<HTMLElement>('[data-notif-count]');
    const bell = document.querySelector<SVGElement>('.notif-bell-svg');
    const unreadCount = () =>
      Number.parseInt(badge?.textContent || '0', 10) || 0;
    let unread = unreadCount();
    const notifications = new MutationObserver(() => {
      const next = unreadCount();
      if (
        next > unread &&
        !preference.matches &&
        !document.hidden &&
        bell?.animate
      ) {
        bellAnimation?.cancel();
        bellAnimation = bell.animate(
          [
            { transform: 'rotate(0deg)', offset: 0 },
            { transform: 'rotate(-9deg)', offset: 0.2 },
            { transform: 'rotate(7deg)', offset: 0.55 },
            { transform: 'rotate(-3deg)', offset: 0.8 },
            { transform: 'rotate(0deg)', offset: 1 },
          ],
          { duration: 300, easing: 'ease-out' },
        );
      }
      unread = next;
    });
    if (badge)
      notifications.observe(badge, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    const visibility = () => {
      root.dataset.dashPaused = String(document.hidden);
      if (document.hidden) bellAnimation?.cancel();
    };
    const observePending = () =>
      root
        .querySelectorAll<HTMLElement>('[data-dash-reveal]:not([data-dash-entered])')
        .forEach((card) => observer?.observe(card));
    // Cartões que surgem depois da montagem também precisam entrar,
    // senão ficariam ocultos pela regra de espera do CSS.
    const added = new MutationObserver(observePending);
    const configure = () => {
      observer?.disconnect();
      added.disconnect();
      const motion =
        !presented &&
        !preference.matches &&
        'IntersectionObserver' in window;
      root.dataset.dashMotion = motion ? 'on' : 'off';
      if (preference.matches) bellAnimation?.cancel();
      if (!motion) {
        counting.forEach((finish) => finish());
        return;
      }
      observer = new IntersectionObserver(
        (entries) => {
          presented = true;
          let order = 0;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const card = entry.target as HTMLElement;
            const delay = Math.min(order++, 4) * 25;
            card.style.setProperty('--dash-entry-delay', `${delay}ms`);
            card.dataset.dashEntered = 'true';
            card
              .querySelectorAll<HTMLElement>('[data-dash-number]')
              .forEach((number) => countUp(number, delay, counting));
            observer.unobserve(card);
          }
        },
        { threshold: 0.12 },
      );
      observePending();
      added.observe(root, { childList: true, subtree: true });
    };
    visibility();
    configure();
    preference.addEventListener('change', configure);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer?.disconnect();
      added.disconnect();
      counting.forEach((finish) => finish());
      notifications.disconnect();
      bellAnimation?.cancel();
      preference.removeEventListener('change', configure);
      document.removeEventListener('visibilitychange', visibility);
      delete root.dataset.dashMotion;
      delete root.dataset.dashPaused;
    };
  }, [ref]);
}
