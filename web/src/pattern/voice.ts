import { MACHINES, TOM_IDS, VOICE_MACHINES, type Machine, type TrackId, type VoiceMachine } from './types';

/**
 * Qué pistas tiene implementadas cada máquina. Es la fuente de verdad para el motor y para la UI.
 * Lo que una máquina no define suena con la 808 (la 606 real no tenía clap, ride ni cowbell;
 * Simmons solo tiene toms). Linn y DMX se suman en el paso 3 de la Fase 2.
 */
export const VOICE_COVERAGE: Record<VoiceMachine, readonly TrackId[]> = {
  '808': ['BD', 'SD', 'CL', 'RS', 'CH', 'OH', 'LT', 'MT', 'HT', 'CY', 'RD', 'CB', 'PR'],
  '606': ['BD', 'SD', 'CH', 'OH', 'LT', 'MT', 'HT'],
  linn: [],
  dmx: [],
  simmons: ['LT', 'MT', 'HT'],
};

export function isTom(id: TrackId) {
  return (TOM_IDS as readonly TrackId[]).includes(id);
}

/** Máquinas que se pueden elegir para una pista: Simmons solo en toms. */
export function machinesFor(id: TrackId): readonly VoiceMachine[] {
  return isTom(id) ? VOICE_MACHINES : MACHINES;
}

/** Máquina pedida para la pista: su override si es válido, si no la global. */
export function effectiveMachine(track: { id: TrackId; machine?: VoiceMachine }, global: Machine): VoiceMachine {
  return track.machine && machinesFor(track.id).includes(track.machine) ? track.machine : global;
}

/** Máquina que realmente suena: la pedida si tiene esa voz, si no la 808. */
export function soundingMachine(machine: VoiceMachine, id: TrackId): VoiceMachine {
  return VOICE_COVERAGE[machine].includes(id) ? machine : '808';
}
