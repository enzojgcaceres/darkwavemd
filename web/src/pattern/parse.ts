import {
  BPM_MAX,
  BPM_MIN,
  MACHINES,
  STEPS_PER_BAR,
  SWING_MAX,
  SWING_MIN,
  TRACK_IDS,
  type Machine,
  type Notation,
  type NotationTrack,
  type ParseError,
  type ParseResult,
  type Step,
  type TrackId,
} from './types';

export const DEFAULT_HEADER = { bpm: 120, swing: 0, machine: '808' as Machine };

const SYMBOLS: Record<string, Step> = { X: 127, x: 100, o: 50, '.': 0 };
const HEADER_KEYS = ['BPM', 'SWING', 'MACHINE'] as const;
type HeaderKey = (typeof HEADER_KEYS)[number];

/** Error de una sola línea: se reporta el primero y se deja de procesar esa línea. */
class LineError extends Error {
  constructor(
    readonly column: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Parsea la notación de texto (docs/SPEC.md · «Notación de texto»).
 * Junta un error por línea, con línea y columna desde 1. Si hay errores no devuelve patrón.
 */
export function parseNotation(text: string): ParseResult {
  const errors: ParseError[] = [];
  const header: Partial<Record<HeaderKey, number | Machine>> = {};
  const tracks: NotationTrack[] = [];

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (raw.trim() === '') return;
    try {
      if (raw.includes(':')) {
        const track = parseTrackLine(raw);
        if (tracks.some((t) => t.id === track.id)) {
          throw new LineError(firstNonSpace(raw), `Pista '${track.id}' duplicada`);
        }
        tracks.push(track);
      } else {
        parseHeaderLine(raw, header);
      }
    } catch (e) {
      if (!(e instanceof LineError)) throw e;
      errors.push({ line, column: e.column, message: e.message });
    }
  });

  if (errors.length > 0) return { ok: false, errors };

  const length = Math.max(STEPS_PER_BAR, ...tracks.map((t) => t.steps.length));
  const notation: Notation = {
    bpm: (header.BPM as number | undefined) ?? DEFAULT_HEADER.bpm,
    swing: (header.SWING as number | undefined) ?? DEFAULT_HEADER.swing,
    machine: (header.MACHINE as Machine | undefined) ?? DEFAULT_HEADER.machine,
    tracks: tracks.map((t) => ({ id: t.id, steps: repeatTo(t.steps, length) })),
  };
  return { ok: true, notation, bars: length / STEPS_PER_BAR };
}

function parseHeaderLine(raw: string, header: Partial<Record<HeaderKey, number | Machine>>) {
  const tokens = [...raw.matchAll(/\S+/g)].map((m) => ({ text: m[0], column: m.index + 1 }));

  for (let i = 0; i < tokens.length; i += 2) {
    const keyToken = tokens[i]!;
    const valueToken = tokens[i + 1];
    const key = keyToken.text.toUpperCase();

    if (!isHeaderKey(key)) {
      throw new LineError(
        keyToken.column,
        `Clave de cabecera desconocida '${keyToken.text}'. Usá BPM, SWING o MACHINE`,
      );
    }
    if (key in header) throw new LineError(keyToken.column, `Clave '${key}' repetida`);
    if (!valueToken) throw new LineError(keyToken.column, `Clave '${key}' sin valor`);

    header[key] =
      key === 'MACHINE'
        ? parseMachine(valueToken.text, valueToken.column)
        : key === 'BPM'
          ? parseIntInRange('BPM', valueToken.text, valueToken.column, BPM_MIN, BPM_MAX)
          : parseIntInRange('SWING', valueToken.text, valueToken.column, SWING_MIN, SWING_MAX);
  }
}

function parseIntInRange(name: string, text: string, column: number, min: number, max: number) {
  if (!/^\d+$/.test(text)) throw new LineError(column, `${name} debe ser un número entero, no '${text}'`);
  const value = Number(text);
  if (value < min || value > max) {
    throw new LineError(column, `${name} debe estar entre ${min} y ${max}; vale ${value}`);
  }
  return value;
}

function parseMachine(text: string, column: number): Machine {
  const value = text.toLowerCase();
  if (!(MACHINES as readonly string[]).includes(value)) {
    throw new LineError(column, `Máquina desconocida '${text}'. Opciones: ${MACHINES.join(', ')}`);
  }
  return value as Machine;
}

function parseTrackLine(raw: string): NotationTrack {
  const colon = raw.indexOf(':');
  const codeColumn = firstNonSpace(raw);
  const id = raw.slice(0, colon).trim().toUpperCase();
  if (!isTrackId(id)) {
    throw new LineError(
      codeColumn,
      `Pista desconocida '${raw.slice(0, colon).trim()}'. Códigos: ${TRACK_IDS.join(', ')}`,
    );
  }

  // Recorre los pasos agrupándolos en compases; los espacios se ignoran en cualquier parte.
  type Bar = { steps: Step[]; column: number };
  const bars: Bar[] = [];
  let current: Bar = { steps: [], column: colon + 2 };
  let sawStep = false;

  for (let i = colon + 1; i < raw.length; i++) {
    const ch = raw[i]!;
    const column = i + 1;
    if (ch === ' ' || ch === '\t') continue;
    if (ch === '|') {
      bars.push(current);
      current = { steps: [], column: column + 1 };
      continue;
    }
    const step = SYMBOLS[ch];
    if (step === undefined) throw new LineError(column, `Símbolo inválido '${ch}'. Usá X, x, o o .`);
    if (current.steps.length === 0) current.column = column;
    current.steps.push(step);
    sawStep = true;
  }
  bars.push(current);

  if (!sawStep) throw new LineError(colon + 2, `Pista '${id}' sin pasos`);

  // Se toleran | al principio y al final: descarta los compases vacíos de los extremos.
  if (bars[0]!.steps.length === 0) bars.shift();
  if (bars[bars.length - 1]!.steps.length === 0) bars.pop();

  bars.forEach((bar, i) => {
    if (bar.steps.length === 0) throw new LineError(bar.column, `Compás ${i + 1} vacío`);
    if (bar.steps.length !== STEPS_PER_BAR) {
      throw new LineError(
        bar.column,
        `El compás ${i + 1} tiene ${bar.steps.length} pasos; debe tener ${STEPS_PER_BAR}`,
      );
    }
  });

  return { id, steps: bars.flatMap((b) => b.steps) };
}

/** Repite cíclicamente los pasos hasta `length` (la pista corta se repite y se trunca). */
function repeatTo(steps: Step[], length: number): Step[] {
  return Array.from({ length }, (_, i) => steps[i % steps.length]!);
}

function firstNonSpace(raw: string) {
  return raw.search(/\S/) + 1;
}

function isHeaderKey(key: string): key is HeaderKey {
  return (HEADER_KEYS as readonly string[]).includes(key);
}

function isTrackId(id: string): id is TrackId {
  return (TRACK_IDS as readonly string[]).includes(id);
}
