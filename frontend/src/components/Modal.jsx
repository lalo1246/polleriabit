import { useEffect } from 'react';
import { SITE } from '../config.js';

const { comun } = SITE.textos;

export default function Modal({ titulo, onClose, hayCambios = false, ocupado = false, footer, children }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (ocupado) return;
      if (hayCambios && !window.confirm(comun.confirmarDescartar)) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflowAnterior;
    };
  }, [hayCambios, ocupado, onClose]);

  const intentarCerrar = () => {
    if (ocupado) return;
    if (hayCambios && !window.confirm(comun.confirmarDescartar)) return;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-tinta/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div className="absolute inset-0" onClick={intentarCerrar} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full flex-col bg-superficie sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-3xl sm:shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-tinta/10 px-4 py-3 sm:px-6 sm:py-4">
          <h2 className="font-display min-w-0 truncate text-xl font-extrabold sm:text-2xl">{titulo}</h2>
          <button
            type="button"
            onClick={intentarCerrar}
            disabled={ocupado}
            aria-label={comun.cerrar}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tinta/20 text-2xl leading-none text-tinta disabled:opacity-40"
          >
            ×
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && (
          <footer className="shrink-0 border-t border-tinta/10 bg-superficie px-4 py-3 sm:rounded-b-3xl sm:px-6 sm:py-4">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
