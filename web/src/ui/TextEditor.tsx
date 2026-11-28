import { useRef } from 'react';
import { useStudio } from '../state/store';

/** Editor de notación. Lo que escribís se guarda tal cual; los errores se listan debajo. */
export function TextEditor() {
  const text = useStudio((s) => s.text);
  const errors = useStudio((s) => s.errors);
  const setText = useStudio((s) => s.setText);
  const ref = useRef<HTMLTextAreaElement>(null);

  /** Lleva el cursor a la línea y columna del error. */
  const goTo = (line: number, column: number) => {
    const el = ref.current;
    if (!el) return;
    const lines = el.value.split('\n');
    const offset = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0) + column - 1;
    el.focus();
    el.setSelectionRange(offset, offset + 1);
  };

  return (
    <section className="editor">
      <p className="legend">
        <code>X</code> acento · <code>x</code> normal · <code>o</code> ghost · <code>.</code> silencio ·{' '}
        <code>|</code> separa compases
      </p>
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        rows={Math.max(6, text.split('\n').length + 1)}
        aria-label="Patrón en notación de texto"
        aria-invalid={errors.length > 0}
      />
      {errors.length > 0 && (
        <ul className="errors">
          {errors.map((e) => (
            <li key={`${e.line}:${e.column}`}>
              <button onClick={() => goTo(e.line, e.column)}>
                línea {e.line}, col {e.column}
              </button>{' '}
              {e.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
