import { useEffect, useMemo, useState } from 'react';
import { engine } from './audio/engine';
import { patternFromNotation } from './pattern/defaults';
import { parseNotation } from './pattern/parse';
import { TRACK_IDS } from './pattern/types';

// Pantalla de prueba del paso 3 (temporal): la reemplazan grilla y editor en el paso 4.

/** Las 13 voces en orden, una por negra: BD, SD, CL, RS | CH, OH, LT, MT | HT, CY, RD, CB | PR. */
const VOICE_CHECK =
  'BPM 100\n' +
  TRACK_IDS.map((id, i) => {
    const steps = Array.from({ length: 64 }, (_, s) => (s === i * 4 ? 'x' : '.')).join('');
    return `${id}: ${steps.match(/.{16}/g)!.join('|')}`;
  }).join('\n');

const SPEC_EXAMPLE = `BD: x.......x.x.....|x.......x.......
SD: ....X.......X...|....X.......X.xo
CH: x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.`;

const TEST_PATTERNS: Record<string, string> = {
  'Motorik post punk (138)': `BPM 138 SWING 0 MACHINE linn
BD: x...x...x...x...
SD: ....X.......X...
CH: x.x.x.x.x.x.x.x.`,
  'Ejemplo de la spec, 2 compases (138)': `BPM 138 SWING 0\n${SPEC_EXAMPLE}`,
  'Mismo ejemplo con SWING 50': `BPM 138 SWING 50\n${SPEC_EXAMPLE}`,
  'Prueba de las 13 voces (100)': VOICE_CHECK,
};

export function App() {
  const [selected, setSelected] = useState(Object.keys(TEST_PATTERNS)[0]!);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState<number | null>(null);

  const text = TEST_PATTERNS[selected]!;
  const parsed = useMemo(() => parseNotation(text), [text]);

  useEffect(() => {
    if (parsed.ok) engine.setPattern(patternFromNotation(parsed.notation));
  }, [parsed]);

  useEffect(() => engine.onStep(setStep), []);

  const toggle = async () => {
    if (engine.isPlaying) {
      engine.stop();
      setPlaying(false);
    } else {
      await engine.play();
      setPlaying(true);
    }
  };

  const bars = parsed.ok ? parsed.bars : 1;

  return (
    <main style={styles.main}>
      <h1>Darkwave DM · prueba de motor (808)</h1>

      <div style={styles.row}>
        <button onClick={toggle} style={styles.button}>
          {playing ? '■ Stop' : '▶ Play'}
        </button>
        <select value={selected} onChange={(e) => setSelected(e.target.value)} style={styles.select}>
          {Object.keys(TEST_PATTERNS).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <span>
          {step === null
            ? 'detenido'
            : `compás ${Math.floor(step / 16) + 1}/${bars} · paso ${(step % 16) + 1}/16`}
        </span>
      </div>

      {parsed.ok ? (
        <pre style={styles.pre}>{text}</pre>
      ) : (
        <pre style={{ ...styles.pre, color: '#ff6b6b' }}>
          {parsed.errors.map((e) => `línea ${e.line}, col ${e.column}: ${e.message}`).join('\n')}
        </pre>
      )}
    </main>
  );
}

const styles = {
  main: {
    fontFamily: 'ui-monospace, monospace',
    padding: 24,
    background: '#0a0a0a',
    color: '#7dff9a',
    minHeight: '100vh',
  },
  row: { display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16 },
  button: { font: 'inherit', padding: '8px 16px', background: '#7dff9a', color: '#0a0a0a', border: 0, cursor: 'pointer' },
  select: { font: 'inherit', background: '#111', color: '#7dff9a', border: '1px solid #2a5', padding: 6 },
  pre: { background: '#111', padding: 16, lineHeight: 1.5 },
} as const;
