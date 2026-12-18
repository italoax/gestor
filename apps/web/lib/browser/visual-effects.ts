export function initVisualEffects() {
  if (!document.body.matches('.page-app, .site-effects')) return;
  const lifecycle = new AbortController();
  const on = (target: EventTarget, type: string, listener: (event: any) => void,
    options: AddEventListenerOptions = {}) =>
    target.addEventListener(type, listener, { ...options, signal: lifecycle.signal });
  const prepared = new Set<HTMLElement>();
  const body = document.body;
  const landing = body.classList.contains('site-effects');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const preferenceKey = 'gestor:pause-effects';
  let paused = false;
  try {
    paused = localStorage.getItem(preferenceKey) === '1';
  } catch {
    /* Storage is optional. */
  }
  // No painel os efeitos reiniciam a cada aba e a cada salvamento. O fundo fica
  // na página entre um reinício e outro; recriá-lo fazia a tela piscar.
  let backdrop = body.querySelector<HTMLElement>(':scope > .fx-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'fx-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.innerHTML = '<span></span><span></span>';
    body.prepend(backdrop);
  }
  let observer: IntersectionObserver | undefined;
  let mutation: MutationObserver | undefined;
  let prepareFrame = 0;
  const updatePreference = () => {
    const stopped = paused || reduce.matches;
    document.documentElement.classList.toggle('fx-paused', stopped);
    if (stopped) {
      (
        document.querySelectorAll('.fx-pending') as NodeListOf<HTMLElement>
      ).forEach((el) => el.classList.remove('fx-pending'));
      observer?.disconnect();
    }
  };
  updatePreference();
  on(reduce, 'change', updatePreference);
  on(window, 'storage', (event) => {
    if (event.key !== preferenceKey) return;
    paused = event.newValue === '1';
    updatePreference();
  });

  const cards = landing
    ? '.lp-benefit, .lp-step, .lp-plan'
    : '.ui-summary > div, .disp-card, .plano-card, .srv-card, .msg-card, .int-pag-card';
  // O topo da página entra só por CSS, já na primeira pintura; escondê-lo
  // aqui fazia o texto aparecer, sumir na hidratação e entrar de novo.
  const reveal = landing
    ? '.lp-heading, .lp-benefit, .lp-step, .plan-finder, .lp-plan, .lp-warning, .lp-table-card, .lp-faq-list details'
    : '.app-content > .container > .ui-summary > div, .ui-toolbar, .disp-card, .plano-card, .srv-card, .msg-card, .int-pag-card, .wa-device, .auto-rule';
  const seen = new WeakSet();
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        if (lifecycle.signal.aborted) return;
        entries.forEach(({ target, isIntersecting }) => {
          if (!isIntersecting) return;
          target.classList.remove('fx-pending');
          target.classList.add('fx-enter');
          observer.unobserve(target);
        });
      },
      { threshold: 0.05, rootMargin: '0px 0px 24px 0px' },
    );
  }
  const prepare = () => {
    (document.querySelectorAll(cards) as NodeListOf<HTMLElement>).forEach(
      (el) => { prepared.add(el); el.classList.add('fx-spotlight'); },
    );
    // No painel, os dados e controles ficam visíveis imediatamente.
    // A revelação gradual é reservada à página pública.
    if (!landing || !observer || paused || reduce.matches) return;
    (document.querySelectorAll(reveal) as NodeListOf<HTMLElement>).forEach(
      (el) => {
        if (seen.has(el)) return;
        seen.add(el);
        prepared.add(el);
        // Cascata pela posição entre os irmãos: cartões lado a lado entram
        // em sequência, e cada seção recomeça do zero.
        const position = el.parentElement
          ? Array.prototype.indexOf.call(el.parentElement.children, el)
          : 0;
        el.style.setProperty('--fx-delay', `${Math.min(position, 5) * 80}ms`);
        el.classList.add('fx-pending');
        observer.observe(el);
      },
    );
  };
  prepare();
  // O Next pode substituir o próprio main ao trocar de rota.
  // Observe o body para preparar também os elementos da próxima tela.
  const content = document.body;
  if (content) {
    mutation = new MutationObserver((records) => {
      records.forEach((record) =>
        record.removedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          observer?.unobserve(node);
          (
            (node as Element).querySelectorAll(
              '.fx-pending',
            ) as NodeListOf<HTMLElement>
          ).forEach((el) => observer?.unobserve(el));
        }),
      );
      if (prepareFrame) return;
      prepareFrame = requestAnimationFrame(() => {
        prepareFrame = 0;
        prepare();
      });
    });
    mutation.observe(content, { childList: true, subtree: true });
  }
  on(document, 'animationend', (event) => {
    if (event.animationName === 'fx-enter')
      (event.target as HTMLElement).classList.remove('fx-enter');
  });
  on(document, 'focusin', (event) => {
    const card = (event.target as Element).closest(
      '.fx-pending',
    ) as HTMLElement;
    if (card) {
      card.classList.remove('fx-pending');
      observer?.unobserve(card);
    }
  });

  let pointerFrame = 0,
    activeCard;
  on(document,
    'pointermove',
    (event) => {
      if (
        !finePointer.matches ||
        reduce.matches ||
        paused ||
        event.pointerType === 'touch'
      )
        return;
      const card = (event.target as HTMLElement).closest(
        '.fx-spotlight',
      ) as HTMLElement;
      if (card !== activeCard) {
        cancelAnimationFrame(pointerFrame);
        activeCard?.style.removeProperty('--fx-x');
        activeCard?.style.removeProperty('--fx-y');
        activeCard = card;
      }
      if (!card) return;
      cancelAnimationFrame(pointerFrame);
      pointerFrame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--fx-x', `${event.clientX - rect.left}px`);
        card.style.setProperty('--fx-y', `${event.clientY - rect.top}px`);
      });
    },
    { passive: true },
  );

  let progress: HTMLDivElement | undefined;
  let scrollFrame = 0;
  // Só com mouse: no celular o Safari pinta a própria barra com a cor de
  // elementos fixos no topo, e a linha fazia essa barra mudar ao rolar.
  if (landing && finePointer.matches) {
    progress = document.createElement('div');
    progress.className = 'fx-scroll-line';
    progress.setAttribute('aria-hidden', 'true');
    body.append(progress);
    const paint = () => {
      scrollFrame = 0;
      const length = document.documentElement.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${length > 0 ? Math.min(1, Math.max(0, scrollY / length)) : 0})`;
    };
    const update = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(paint);
    };
    on(window, 'scroll', update, { passive: true });
    on(window, 'resize', update, { passive: true });
    paint();
  }
  return () => {
    lifecycle.abort();
    observer?.disconnect();
    mutation?.disconnect();
    cancelAnimationFrame(prepareFrame);
    cancelAnimationFrame(pointerFrame);
    cancelAnimationFrame(scrollFrame);
    progress?.remove();
    if (!landing) return;
    backdrop.remove();
    document.documentElement.classList.remove('fx-paused');
    for (const element of prepared) {
      element.classList.remove('fx-spotlight', 'fx-pending', 'fx-enter');
      for (const property of ['--fx-delay', '--fx-x', '--fx-y']) element.style.removeProperty(property);
    }
    prepared.clear();
  };
}
