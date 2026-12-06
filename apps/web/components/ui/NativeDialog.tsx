'use client';
import { useEffect, useId, useRef } from 'react';
import { captureDialogReturnFocus, restoreDialogReturnFocus } from '../../lib/browser/dialog-focus.ts';

export function NativeDialog({
  title,
  children,
  footer,
  onClose,
  width = 600,
  className = '',
  returnFocus,
}: {
  title?: React.ReactNode;
  children?: React.ReactNode;
  /** false remove o rodapé; sem valor, mostra o botão Fechar. */
  footer?: React.ReactNode | false;
  onClose?: (...args: any[]) => any;
  width?: number | string;
  className?: string;
  returnFocus?: HTMLElement | null;
}) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    const saved = () => onClose?.();
    element.addEventListener('gestor:submit-success', saved);
    return () => element.removeEventListener('gestor:submit-success', saved);
  }, [onClose]);
  useEffect(() => {
    const element = dialog.current;
    const trigger = captureDialogReturnFocus(returnFocus || document.activeElement);
    element.showModal();
    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
    return () => {
      element.close();
      if (
        !(document.querySelector(
          '.modal-overlay.open, dialog[open]',
        ) as HTMLElement)
      ) {
        document.body.classList.remove('modal-open');
        document.documentElement.classList.remove('modal-open');
      }
      restoreDialogReturnFocus(trigger);
    };
  }, [returnFocus]);
  return (
    <dialog
      ref={dialog}
      className={`modal react-dialog ${className}`}
      style={
        {
          '--dialog-width': typeof width === 'number' ? `${width}px` : width,
        } as React.CSSProperties
      }
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-header">
        <h3 id={titleId}>{title}</h3>
        <button
          type="button"
          className="modal-close"
          aria-label="Fechar"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {children}
      {footer !== false && (
        <div className="modal-footer">
          {footer || (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Fechar
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
