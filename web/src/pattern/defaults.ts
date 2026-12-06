import { DEFAULT_VOICE, STEPS_PER_BAR, TRACK_IDS, type Notation, type Pattern, type Step, type Track, type TrackId } from './types';

export function createTrack(id: TrackId, steps: Step[] = Array(STEPS_PER_BAR).fill(0)): Track {
  return {
    id,
    steps,
    voice: { ...DEFAULT_VOICE },
    fx: { gatedVerb: 0, chorus: 0, crush: 0, drive: 0 },
    gain: 1,
    pan: 0,
    mute: false,
    solo: false,
  };
}

/**
 * Construye un Pattern completo (las 13 pistas) a partir de la notación.
 * Si se pasa un patrón previo, conserva sonido y mixer de cada pista y solo cambia los pasos.
 */
export function patternFromNotation(notation: Notation, previous?: Pattern): Pattern {
  const length = Math.max(STEPS_PER_BAR, ...notation.tracks.map((t) => t.steps.length));
  const silent = (): Step[] => Array(length).fill(0);

  return {
    id: previous?.id ?? 'pattern-1',
    name: previous?.name ?? 'Sin título',
    bpm: notation.bpm,
    swing: notation.swing,
    machine: notation.machine,
    ...(previous?.gateHold !== undefined ? { gateHold: previous.gateHold } : {}),
    tracks: TRACK_IDS.map((id) => {
      const steps = notation.tracks.find((t) => t.id === id)?.steps ?? silent();
      const prev = previous?.tracks.find((t) => t.id === id);
      return prev ? { ...prev, steps } : createTrack(id, steps);
    }),
  };
}
