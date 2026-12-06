// Modelo de datos (docs/SPEC.md · «Modelo JSON»). Es también el contrato del copiloto (Fase 4).

export const TRACK_IDS = ['BD', 'SD', 'CL', 'RS', 'CH', 'OH', 'LT', 'MT', 'HT', 'CY', 'RD', 'CB', 'PR'] as const;
export type TrackId = (typeof TRACK_IDS)[number];

/** Máquinas globales del patrón (cabecera MACHINE). */
export const MACHINES = ['808', '606', 'linn', 'dmx'] as const;
export type Machine = (typeof MACHINES)[number];

/** Máquinas elegibles por pista: las globales más Simmons, que solo tiene toms. */
export const VOICE_MACHINES = [...MACHINES, 'simmons'] as const;
export type VoiceMachine = (typeof VOICE_MACHINES)[number];
export const TOM_IDS = ['LT', 'MT', 'HT'] as const satisfies readonly TrackId[];

/** Velocity del paso; 0 = silencio. */
export type Step = 0 | 50 | 100 | 127;

export const STEPS_PER_BAR = 16;
export const BPM_MIN = 60;
export const BPM_MAX = 200;
export const SWING_MIN = 0;
export const SWING_MAX = 100;

/**
 * Ajustes de síntesis por pista, relativos a los valores por defecto de la máquina:
 * tune en semitonos (0 = afinación de la máquina), decay como multiplicador (1 = decay de la máquina).
 */
export type VoiceParams = { tune: number; decay: number };
export const TUNE_MIN = -12;
export const TUNE_MAX = 12;
export const DECAY_MIN = 0.25;
export const DECAY_MAX = 2;
export const DEFAULT_VOICE: VoiceParams = { tune: 0, decay: 1 };

/** Cantidad de cada efecto, 0–1. gatedVerb y chorus son envíos a buses; crush y drive, inserts. */
export type TrackFx = { gatedVerb: number; chorus: number; crush: number; drive: number };
export const FX_KEYS = ['gatedVerb', 'chorus', 'crush', 'drive'] as const satisfies readonly (keyof TrackFx)[];

/** Ganancia lineal de la pista (1 = 0 dB) y pan (−1 izquierda, 1 derecha). */
export const GAIN_MAX = 1.5;
export const PAN_MIN = -1;
export const PAN_MAX = 1;

/** Hold del gate de la reverb gateada, en ms (docs/SPEC.md: 150 a 300). */
export const GATE_HOLD_MIN = 150;
export const GATE_HOLD_MAX = 300;
export const DEFAULT_GATE_HOLD = 250;

export type Track = {
  id: TrackId;
  steps: Step[]; // múltiplo de 16
  /** Pisa la máquina global para esta pista; sin valor, usa la del patrón. No se escribe en el texto. */
  machine?: VoiceMachine;
  voice: VoiceParams;
  fx: TrackFx;
  gain: number;
  pan: number;
  mute: boolean;
  solo: boolean;
};

export type Pattern = {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  machine: Machine;
  tracks: Track[];
  /** Hold del gate de la reverb gateada en ms; sin valor, DEFAULT_GATE_HOLD. No se escribe en el texto. */
  gateHold?: number;
};

export type Section = {
  name: string;
  patternId: string;
  bars: number;
  fillEvery?: number;
  fillPatternId?: string;
};

export type Song = { patterns: Pattern[]; sections: Section[] };

/** Lo que expresa la notación de texto: un subconjunto de Pattern. */
export type NotationTrack = { id: TrackId; steps: Step[] };
export type Notation = {
  bpm: number;
  swing: number;
  machine: Machine;
  tracks: NotationTrack[];
};

export type ParseError = { line: number; column: number; message: string };

export type ParseResult =
  | { ok: true; notation: Notation; bars: number }
  | { ok: false; errors: ParseError[] };
