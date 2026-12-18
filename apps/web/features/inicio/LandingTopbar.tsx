'use client';
import { useEffect, useRef, useState } from 'react';
import { publicAssetUrl } from '../../lib/publicAssets.ts';

const links = [
  ['#como-funciona', 'Como funciona'],
  ['#planos', 'Planos'],
  ['#aparelhos', 'Aparelhos'],
  ['#duvidas', 'Dúvidas'],
];

// Cabeçalho fixo da página inicial. No computador mostra os atalhos; no
// celular, a logo pequena e um menu sanduíche com os atalhos.
export function LandingTopbar() {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <header ref={header} className="lp-topbar" data-open={open || undefined}>
      <div className="wrap lp-topbar-inner">
        <a className="lp-topbar-brand" href="/" aria-label="IXTV Streaming, início">
          <img
            src={publicAssetUrl('/assets/images/ixlogo.svg')}
            alt=""
            width="828"
            height="350"
          />
        </a>
        <nav id="menu-principal" className="lp-nav" aria-label="Menu principal">
          {links.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
        <button
          ref={button}
          type="button"
          className="lp-menu-button"
          aria-expanded={open}
          aria-controls="menu-principal"
          aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
