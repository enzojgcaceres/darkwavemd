import { describe, expect, it } from 'vitest';
import { patternFromNotation } from './defaults';
import { parseNotation } from './parse';
import { serializeNotation } from './serialize';
import { TRACK_IDS } from './types';

function notationOf(text: string) {
  const r = parseNotation(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.notation;
}

describe('patternFromNotation', () => {
  it('arma las 13 pistas; las que no están en el texto quedan en silencio con la misma duración', () => {
    const p = patternFromNotation(notationOf('BPM 138 MACHINE linn\nBD: x...x...x...x...|x...x...x...x...'));
    expect(p.tracks.map((t) => t.id)).toEqual([...TRACK_IDS]);
    expect(p.tracks.every((t) => t.steps.length === 32)).toBe(true);
    expect(p.tracks.find((t) => t.id === 'SD')!.steps.every((v) => v === 0)).toBe(true);
    expect(p).toMatchObject({ bpm: 138, swing: 0, machine: 'linn' });
    // La grilla muestra 13 filas, pero el texto vuelve a omitir las vacías.
    expect(serializeNotation(p)).toBe(
      'BPM 138  SWING 0  MACHINE linn\nBD: x...x...x...x...|x...x...x...x...',
    );
  });

  it('al reparsear conserva sonido y mixer de cada pista y solo cambia los pasos', () => {
    const first = patternFromNotation(notationOf('SD: ....X.......X...'));
    const sd = first.tracks.find((t) => t.id === 'SD')!;
    sd.gain = 0.5;
    sd.mute = true;
    sd.fx.gatedVerb = 0.8;

    const next = patternFromNotation(notationOf('SD: ....X.......X.xo'), first);
    const sd2 = next.tracks.find((t) => t.id === 'SD')!;
    expect(sd2).toMatchObject({ gain: 0.5, mute: true, fx: { gatedVerb: 0.8 } });
    expect(sd2.steps.slice(-2)).toEqual([100, 50]);
    expect(next.id).toBe(first.id);
  });
});
