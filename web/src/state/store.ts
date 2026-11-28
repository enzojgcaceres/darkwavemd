import { create } from 'zustand';
import { patternFromNotation } from '../pattern/defaults';
import { parseNotation } from '../pattern/parse';
import { serializeNotation } from '../pattern/serialize';
import {
  BPM_MAX,
  BPM_MIN,
  STEPS_PER_BAR,
  SWING_MAX,
  SWING_MIN,
  type Machine,
  type ParseError,
  type Pattern,
  type Step,
  type TrackId,
} from '../pattern/types';

/**
 * Store único (Zustand). Texto y grilla son dos vistas del mismo `pattern`:
 * - Al escribir, manda el texto: se guarda tal cual y, si parsea, actualiza el patrón.
 *   Si no parsea, el patrón queda en el último estado válido y se muestran los errores.
 * - Al editar desde grilla o transporte, el texto se regenera en forma canónica.
 *   Con errores en el texto esas ediciones se bloquean, para no pisar lo que se está escribiendo.
 * No importa el motor de audio: el enlace está en audio/bindEngine.ts, así el store se testea sin Tone.
 */
export type StudioState = {
  pattern: Pattern;
  text: string;
  errors: ParseError[];
  playing: boolean;
  currentStep: number | null;

  setText(text: string): void;
  toggleStep(id: TrackId, index: number): void;
  cycleVelocity(id: TrackId, index: number): void;
  setBpm(bpm: number): void;
  setSwing(swing: number): void;
  setMachine(machine: Machine): void;
  setPlaying(playing: boolean): void;
  setCurrentStep(step: number | null): void;
};

export const INITIAL_TEXT = `BPM 138  SWING 0  MACHINE linn
BD: x...x...x...x...
SD: ....X.......X...
CH: x.x.x.x.x.x.x.x.`;

/** Shift+clic: x → X → o → x; sobre un paso vacío pone un acento. */
const NEXT_VELOCITY: Record<Step, Step> = { 0: 127, 100: 127, 127: 50, 50: 100 };

export function barsOf(pattern: Pattern) {
  return (pattern.tracks[0]?.steps.length ?? STEPS_PER_BAR) / STEPS_PER_BAR;
}

export function createStudioStore(initialText = INITIAL_TEXT) {
  const initial = parseNotation(initialText);
  if (!initial.ok) throw new Error(`Texto inicial inválido: ${JSON.stringify(initial.errors)}`);

  return create<StudioState>()((set, get) => {
    /** Aplica una edición desde grilla o transporte y regenera el texto. */
    const edit = (fn: (p: Pattern) => Pattern) => {
      const { errors, pattern } = get();
      if (errors.length > 0) return;
      const next = fn(pattern);
      set({ pattern: next, text: serializeNotation(next) });
    };

    const editStep = (id: TrackId, index: number, change: (v: Step) => Step) =>
      edit((p) => ({
        ...p,
        tracks: p.tracks.map((t) =>
          t.id === id ? { ...t, steps: t.steps.map((v, i) => (i === index ? change(v) : v)) } : t,
        ),
      }));

    return {
      pattern: patternFromNotation(initial.notation),
      text: initialText,
      errors: [],
      playing: false,
      currentStep: null,

      setText: (text) => {
        const result = parseNotation(text);
        if (result.ok) {
          set({ text, errors: [], pattern: patternFromNotation(result.notation, get().pattern) });
        } else {
          set({ text, errors: result.errors });
        }
      },

      toggleStep: (id, index) => editStep(id, index, (v) => (v === 0 ? 100 : 0)),
      cycleVelocity: (id, index) => editStep(id, index, (v) => NEXT_VELOCITY[v]),

      setBpm: (bpm) => {
        if (Number.isInteger(bpm) && bpm >= BPM_MIN && bpm <= BPM_MAX) edit((p) => ({ ...p, bpm }));
      },
      setSwing: (swing) => {
        if (Number.isInteger(swing) && swing >= SWING_MIN && swing <= SWING_MAX) edit((p) => ({ ...p, swing }));
      },
      setMachine: (machine) => edit((p) => ({ ...p, machine })),

      setPlaying: (playing) => set({ playing }),
      setCurrentStep: (currentStep) => set({ currentStep }),
    };
  });
}

export const useStudio = createStudioStore();
