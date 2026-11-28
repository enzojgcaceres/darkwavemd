// Modelo de datos (docs/SPEC.md · «Modelo JSON»). Es también el contrato del copiloto (Fase 4).

export const TRACK_IDS = ['BD', 'SD', 'CL', 'RS', 'CH', 'OH', 'LT', 'MT', 'HT', 'CY', 'RD', 'CB', 'PR'] as const;
export type TrackId = (typeof TRACK_IDS)[number];

export const MACHINES = ['808', '606', 'linn', 'dmx'] as const;
export type Machine = (typeof MACHINES)[number];

/** Velocity del paso; 0 = silencio. */
export type Step = 0 | 50 | 100 | 127;

export const STEPS_PER_BAR = 16;
export const BPM_MIN = 60;
export const BPM_MAX = 200;
export const SWING_MIN = 0;
export const SWING_MAX = 100;

/** Se define en Fase 2 (parámetros de síntesis por voz). */
export type VoiceParams = Record<string, never>;

export type TrackFx = { gatedVerb: number; chorus: number; crush: number; drive: number };

export type Track = {
  id: TrackId;
  steps: Step[]; // múltiplo de 16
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
