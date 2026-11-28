import { useState } from 'react';

const SEEN_KEY = 'darkwave-dm:help-seen';

/** Preferencia por navegador; si el storage no está disponible, la ayuda simplemente vuelve a abrirse. */
function helpSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markHelpSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Sin storage: no se recuerda, no es crítico.
  }
}

/** Botón "?" y panel de ayuda. Se abre solo la primera vez; después, con el botón. */
export function HelpPanel() {
  const [open, setOpen] = useState(() => !helpSeen());

  const close = () => {
    markHelpSeen();
    setOpen(false);
  };

  return (
    <>
      <button className="help-toggle" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open}>
        ?
      </button>
      {open && (
        <aside className="help" aria-label="Ayuda">
          <header>
            <strong>Cómo se usa</strong>
            <button onClick={close} aria-label="Cerrar ayuda">
              ×
            </button>
          </header>
          <p>
            Escribí el ritmo en el editor de abajo o tocá la grilla: son la misma cosa, se actualizan entre sí.
            Dale <kbd>espacio</kbd> y suena en loop; los cambios se escuchan en la vuelta siguiente.
          </p>
          <p>Una línea por pista, 16 pasos por compás, compases separados por <code>|</code>:</p>
          <pre>{`BPM 138  SWING 0  MACHINE linn
BD: x...x...x...x...|x...x...x.x.x...
SD: ....X.......X...|....X.......X.xo
CH: x.x.x.x.x.x.x.x.`}</pre>
          <dl>
            <dt>
              <code>X</code> <code>x</code> <code>o</code> <code>.</code>
            </dt>
            <dd>acento · normal · ghost · silencio</dd>
            <dt>Cabecera</dt>
            <dd>
              <code>BPM</code> 60–200 · <code>SWING</code> 0–100 · <code>MACHINE</code> 808, 606, linn, dmx. Es opcional.
            </dd>
            <dt>Pistas</dt>
            <dd>
              BD bombo · SD caja · CL clap · RS rimshot · CH/OH hat cerrado/abierto · LT MT HT toms · CY crash · RD
              ride · CB cowbell · PR percusión
            </dd>
            <dt>Compases</dt>
            <dd>Si una pista tiene menos compases que otra, se repite (en el ejemplo, CH).</dd>
            <dt>Grilla</dt>
            <dd>clic prende/apaga · shift+clic rota acento/ghost</dd>
            <dt>Atajos</dt>
            <dd>
              <kbd>espacio</kbd> play/stop (fuera del editor) · <kbd>Ctrl/Cmd+Enter</kbd> play/stop desde cualquier lado
            </dd>
          </dl>
          <p className="dim">Si escribís algo mal, el error aparece debajo del editor con línea y columna; mientras tanto sigue sonando lo último válido.</p>
        </aside>
      )}
    </>
  );
}
