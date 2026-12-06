import { create } from 'zustand';
import { patternFromNotation } from '../pattern/defaults';
import { parseNotation } from '../pattern/parse';
import { serializeNotation } from '../pattern/serialize';
import { machinesFor } from '../pattern/voice';
import {
  BPM_MAX,
  BPM_MIN,
  DECAY_MAX,
  DECAY_MIN,
  GAIN_MAX,
  GATE_HOLD_MAX,
  GATE_HOLD_MIN,
  PAN_MAX,
  PAN_MIN,
  STEPS_PER_BAR,
  SWING_MAX,
  SWING_MIN,
  TUNE_MAX,
  TUNE_MIN,
  type Machine,
  type ParseError,
  type Pattern,
  type Step,
  type Track,
  type TrackFx,
  type TrackId,
  type VoiceMachine,
  type VoiceParams,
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
  /** `null` vuelve a la máquina global. Simmons fuera de los toms se ignora. */
  setTrackMachine(id: TrackId, machine: VoiceMachine | null): void;
  setVoiceParam(id: TrackId, param: keyof VoiceParams, value: number): void;
  setTrackLevel(id: TrackId, param: 'gain' | 'pan', value: number): void;
  setTrackFx(id: TrackId, fx: keyof TrackFx, value: number): void;
  toggleMute(id: TrackId): void;
  toggleSolo(id: TrackId): void;
  setGateHold(ms: number): void;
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

    /** Cambios de sonido por pista: no están en el texto, así que no lo regeneran ni se bloquean. */
    const editTrack = (id: TrackId, fn: (t: Track) => Track) =>
      set((s) => ({ pattern: { ...s.pattern, tracks: s.pattern.tracks.map((t) => (t.id === id ? fn(t) : t)) } }));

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

      setTrackMachine: (id, machine) => {
        if (machine !== null && !machinesFor(id).includes(machine)) return;
        editTrack(id, ({ machine: _old, ...rest }) => (machine === null ? rest : { ...rest, machine }));
      },
      setVoiceParam: (id, param, value) => {
        const [min, max] = param === 'tune' ? [TUNE_MIN, TUNE_MAX] : [DECAY_MIN, DECAY_MAX];
        if (!Number.isFinite(value)) return;
        const clamped = Math.min(max, Math.max(min, value));
        editTrack(id, (t) => ({ ...t, voice: { ...t.voice, [param]: clamped } }));
      },
      setTrackLevel: (id, param, value) => {
        if (!Number.isFinite(value)) return;
        const [min, max] = param === 'gain' ? [0, GAIN_MAX] : [PAN_MIN, PAN_MAX];
        editTrack(id, (t) => ({ ...t, [param]: clamp(value, min, max) }));
      },
      setTrackFx: (id, fx, value) => {
        if (!Number.isFinite(value)) return;
        editTrack(id, (t) => ({ ...t, fx: { ...t.fx, [fx]: clamp(value, 0, 1) } }));
      },
      toggleMute: (id) => editTrack(id, (t) => ({ ...t, mute: !t.mute })),
      toggleSolo: (id) => editTrack(id, (t) => ({ ...t, solo: !t.solo })),
      setGateHold: (ms) => {
        if (!Number.isFinite(ms)) return;
        set((s) => ({ pattern: { ...s.pattern, gateHold: Math.round(clamp(ms, GATE_HOLD_MIN, GATE_HOLD_MAX)) } }));
      },

      setPlaying: (playing) => set({ playing }),
      setCurrentStep: (currentStep) => set({ currentStep }),
    };
  });
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export const useStudio = createStudioStore();
