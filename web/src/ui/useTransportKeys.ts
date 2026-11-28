import { useEffect } from 'react';
import { togglePlay } from '../audio/bindEngine';

/** Campos donde el espacio tiene que escribir un espacio: editor de notación e inputs de texto o número. */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return ['text', 'number', 'search', 'email', 'url', 'password', 'tel'].includes(target.type);
  }
  return false;
}

/**
 * Atajos de transporte, como en un DAW:
 * - Espacio: Play/Stop, salvo mientras se escribe en un campo de texto.
 * - Ctrl+Enter / Cmd+Enter: Play/Stop desde cualquier lado, incluso escribiendo.
 * El espacio se intercepta también en el keyup: si no, un botón con foco (por ejemplo una celda
 * recién clicada) se activaría y el espacio prendería o apagaría ese paso.
 */
export function useTransportKeys() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!e.repeat) void togglePlay();
        return;
      }
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        e.preventDefault();
        if (!e.repeat) void togglePlay();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);
}
