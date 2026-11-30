import type * as Tone from 'tone';
import type { TrackId, VoiceMachine } from '../../pattern/types';
import { soundingMachine } from '../../pattern/voice';
import type { Voice, VoiceFactory, VoicePool } from './common';
import { create606Voice } from './m606';
import { create808Voice } from './m808';
import { createSimmonsVoice } from './simmons';

export type { Voice, VoicePool } from './common';

const FACTORIES: Partial<Record<VoiceMachine, VoiceFactory>> = {
  '808': create808Voice,
  '606': create606Voice,
  simmons: createSimmonsVoice,
};

/** Crea la voz de la pista para la máquina pedida; si no la define, usa la 808. */
export function createVoice(machine: VoiceMachine, id: TrackId, out: Tone.InputNode, pool: VoicePool): Voice {
  const sounding = soundingMachine(machine, id);
  const voice = FACTORIES[sounding]?.(id, out, pool) ?? create808Voice(id, out, pool);
  if (!voice) throw new Error(`La 808 no define la pista ${id}`);
  return voice;
}
