import { describe, expect, it } from 'vitest';
import { parseNotation } from './parse';
import { serializeNotation } from './serialize';
import type { Notation, ParseResult, Step } from './types';

/** Convierte una cadena de símbolos en pasos, para escribir expectativas legibles. */
const s = (str: string): Step[] =>
  [...str].map((c) => ({ X: 127, x: 100, o: 50, '.': 0 })[c] as Step);

function ok(result: ParseResult) {
  if (!result.ok) throw new Error(`Se esperaba ok, hubo errores: ${JSON.stringify(result.errors)}`);
  return result;
}

function errs(result: ParseResult) {
  if (result.ok) throw new Error('Se esperaban errores y parseó bien');
  return result.errors;
}

// Los seis presets de docs/SPEC.md, con su cabecera.
const PRESETS: Record<string, string> = {
  motorik: `BPM 138 SWING 0 MACHINE linn
BD: x...x...x...x...
SD: ....X.......X...
CH: x.x.x.x.x.x.x.x.`,
  postPunkAcelerado: `BPM 150 SWING 0 MACHINE 606
BD: x.......x.x.....
SD: ....X.......X...
CH: XxxxXxxxXxxxXxxx`,
  tribal: `BPM 140 SWING 0 MACHINE linn
BD: x.......x.......
SD: ....X.......X...
LT: X.x.X.x.X.x.X.x.
HT: ..........x...x.`,
  coldwave: `BPM 118 SWING 0 MACHINE 808
BD: x.....x...x.....
SD: ....X.......X...
CL: ............x...
CH: ..x...x...x...x.`,
  ebm: `BPM 122 SWING 0 MACHINE dmx
BD: X...X...X...X...
SD: ....X.......X...
OH: ..x...x...x...x.`,
  halfTime: `BPM 96 SWING 0 MACHINE linn
BD: x.........x.....
SD: ........X.......
CH: x.x.x.x.x.x.x.x.`,
};

describe('parseNotation · casos válidos', () => {
  it('parsea el ejemplo de la spec (2 compases, los cuatro símbolos)', () => {
    const r = ok(
      parseNotation(`BPM 138  SWING 0  MACHINE linn
BD: x.......x.x.....|x.......x.......
SD: ....X.......X...|....X.......X.xo
CH: x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.`),
    );
    expect(r.bars).toBe(2);
    expect(r.notation).toEqual<Notation>({
      bpm: 138,
      swing: 0,
      machine: 'linn',
      tracks: [
        { id: 'BD', steps: s('x.......x.x.....x.......x.......') },
        { id: 'SD', steps: s('....X.......X.......X.......X.xo') },
        { id: 'CH', steps: s('x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.') },
      ],
    });
  });

  it.each(Object.entries(PRESETS))('parsea el preset %s', (_name, text) => {
    const r = ok(parseNotation(text));
    expect(r.bars).toBe(1);
    expect(r.notation.tracks.every((t) => t.steps.length === 16)).toBe(true);
  });

  it('mapea velocities: X=127, x=100, o=50, .=0', () => {
    const r = ok(parseNotation('SD: Xxo.Xxo.Xxo.Xxo.'));
    expect(r.notation.tracks[0]!.steps.slice(0, 4)).toEqual([127, 100, 50, 0]);
  });

  it('usa la cabecera por defecto si falta: BPM 120, SWING 0, MACHINE 808', () => {
    const r = ok(parseNotation('BD: x...x...x...x...'));
    expect(r.notation).toMatchObject({ bpm: 120, swing: 0, machine: '808' });
  });

  it('acepta una cabecera parcial y en cualquier orden', () => {
    const r = ok(parseNotation('machine DMX  bpm 100\nBD: x...............'));
    expect(r.notation).toMatchObject({ bpm: 100, swing: 0, machine: 'dmx' });
  });

  it('ignora espacios dentro de los pasos y alrededor de código y separadores', () => {
    const r = ok(parseNotation('  bd :  x... x... x... x... | x... .... .... ....  '));
    expect(r.notation.tracks[0]).toEqual({ id: 'BD', steps: s('x...x...x...x...x...............') });
  });

  it('tolera | al principio y al final', () => {
    const r = ok(parseNotation('BD: |x...x...x...x...|'));
    expect(r.bars).toBe(1);
  });

  it('ignora líneas vacías y CRLF', () => {
    const r = ok(parseNotation('\r\nBPM 90\r\n\r\nBD: x...............\r\n'));
    expect(r.notation.bpm).toBe(90);
    expect(r.notation.tracks).toHaveLength(1);
  });

  it('repite cíclicamente la pista más corta hasta la duración de la más larga', () => {
    const r = ok(
      parseNotation(`BD: x...............|.x..............|..x.............
SD: X...............|.X..............
CH: x.x.x.x.x.x.x.x.`),
    );
    expect(r.bars).toBe(3);
    const [bd, sd, ch] = r.notation.tracks;
    expect(bd!.steps).toHaveLength(48);
    // 3 contra 2 compases → A B A
    expect(sd!.steps).toEqual(s('X................X..............X...............'));
    expect(ch!.steps).toEqual(s('x.x.x.x.x.x.x.x.'.repeat(3)));
  });

  it('acepta un texto sin pistas: un compás en silencio', () => {
    const r = ok(parseNotation('BPM 100'));
    expect(r.bars).toBe(1);
    expect(r.notation.tracks).toEqual([]);
  });

  it('acepta los límites de BPM y swing', () => {
    expect(ok(parseNotation('BPM 60 SWING 0')).notation.bpm).toBe(60);
    expect(ok(parseNotation('BPM 200 SWING 100')).notation.swing).toBe(100);
  });
});

describe('parseNotation · errores con línea y columna', () => {
  it('compás con menos de 16 pasos', () => {
    const e = errs(parseNotation('BPM 120\nBD: x...x...x...x..'));
    expect(e).toEqual([{ line: 2, column: 5, message: expect.stringMatching(/15 pasos/) }]);
  });

  it('compás con más de 16 pasos, en el segundo compás', () => {
    const e = errs(parseNotation('SD: ....X.......X...|....X.......X....'));
    expect(e).toEqual([{ line: 1, column: 22, message: expect.stringMatching(/17 pasos/) }]);
  });

  it('símbolo inválido', () => {
    const e = errs(parseNotation('CH: x.x.x.y.x.x.x.x.'));
    expect(e).toEqual([{ line: 1, column: 11, message: expect.stringMatching(/'y'/) }]);
  });

  it('código de pista desconocido', () => {
    const e = errs(parseNotation('BPM 120\n  KK: x...............'));
    expect(e).toEqual([{ line: 2, column: 3, message: expect.stringMatching(/KK/) }]);
  });

  it('pista duplicada (también si cambia mayúsculas)', () => {
    const e = errs(parseNotation('BD: x...............\nbd: ....x...........'));
    expect(e).toEqual([{ line: 2, column: 1, message: expect.stringMatching(/duplicada/) }]);
  });

  it('pista sin pasos', () => {
    const e = errs(parseNotation('BD:   '));
    expect(e).toEqual([{ line: 1, column: 4, message: expect.stringMatching(/sin pasos/) }]);
  });

  it('compás vacío en el medio (||)', () => {
    const e = errs(parseNotation('BD: x...............||x...............'));
    expect(e).toEqual([{ line: 1, column: 22, message: expect.stringMatching(/vacío/) }]);
  });

  it('BPM fuera de rango', () => {
    const e = errs(parseNotation('BPM 210'));
    expect(e).toEqual([{ line: 1, column: 5, message: expect.stringMatching(/60.*200/) }]);
  });

  it('BPM no entero', () => {
    const e = errs(parseNotation('BPM 92.5'));
    expect(e).toEqual([{ line: 1, column: 5, message: expect.stringMatching(/entero/) }]);
  });

  it('swing fuera de rango', () => {
    const e = errs(parseNotation('BPM 120 SWING 101'));
    expect(e).toEqual([{ line: 1, column: 15, message: expect.stringMatching(/0.*100/) }]);
  });

  it('máquina desconocida', () => {
    const e = errs(parseNotation('MACHINE 909'));
    expect(e).toEqual([{ line: 1, column: 9, message: expect.stringMatching(/909/) }]);
  });

  it('clave de cabecera desconocida', () => {
    const e = errs(parseNotation('BPM 120 TEMPO 3'));
    expect(e).toEqual([{ line: 1, column: 9, message: expect.stringMatching(/TEMPO/) }]);
  });

  it('clave de cabecera sin valor', () => {
    const e = errs(parseNotation('BPM'));
    expect(e).toEqual([{ line: 1, column: 1, message: expect.stringMatching(/sin valor/) }]);
  });

  it('clave de cabecera repetida', () => {
    const e = errs(parseNotation('BPM 120\nBPM 130'));
    expect(e).toEqual([{ line: 2, column: 1, message: expect.stringMatching(/repetid/) }]);
  });

  it('junta todos los errores, no solo el primero', () => {
    const e = errs(parseNotation('BPM 999\nBD: x..\nZZ: x...............'));
    expect(e.map((x) => x.line)).toEqual([1, 2, 3]);
  });
});

describe('serializeNotation', () => {
  it('escribe cabecera, pistas en orden canónico y compases separados por |', () => {
    const text = serializeNotation({
      bpm: 138,
      swing: 10,
      machine: 'linn',
      tracks: [
        { id: 'CH', steps: s('x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.') },
        { id: 'BD', steps: s('x.......x.x.....x.......x.......') },
      ],
    });
    expect(text).toBe(`BPM 138  SWING 10  MACHINE linn
BD: x.......x.x.....|x.......x.......
CH: x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.`);
  });

  it('omite las pistas vacías', () => {
    const text = serializeNotation({
      bpm: 120,
      swing: 0,
      machine: '808',
      tracks: [
        { id: 'BD', steps: s('x...............') },
        { id: 'SD', steps: s('................') },
      ],
    });
    expect(text).toBe('BPM 120  SWING 0  MACHINE 808\nBD: x...............');
  });
});

describe('ida y vuelta', () => {
  it.each(Object.entries(PRESETS))('texto → JSON → texto → JSON conserva el preset %s', (_name, text) => {
    const first = ok(parseNotation(text)).notation;
    const again = ok(parseNotation(serializeNotation(first))).notation;
    expect(again).toEqual(first);
  });

  it('el texto canónico se reproduce idéntico', () => {
    const canonical = `BPM 138  SWING 0  MACHINE linn
BD: x.......x.x.....|x.......x.......
SD: ....X.......X...|....X.......X.xo
CH: x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.`;
    expect(serializeNotation(ok(parseNotation(canonical)).notation)).toBe(canonical);
  });
});
