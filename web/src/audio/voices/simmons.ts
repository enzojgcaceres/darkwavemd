import { NodeBag, filter, len, membrane, noise, pitch, type VoiceFactory } from './common';

/**
 * Simmons SDS-V: toms eléctricos de los 80. Seno con barrido de pitch descendente largo
 * (el "piuuu") más ruido por pasabanda que acompaña el ataque. Solo toms.
 */
const TOMS = { LT: { hz: 90, decay: 0.7 }, MT: { hz: 130, decay: 0.6 }, HT: { hz: 180, decay: 0.5 } } as const;

export const createSimmonsVoice: VoiceFactory = (id, out) => {
  if (id !== 'LT' && id !== 'MT' && id !== 'HT') return null;
  const { hz, decay } = TOMS[id];
  const bag = new NodeBag();

  // pitchDecay largo y octaves alto: el barrido es lo que lo hace Simmons.
  const body = membrane(bag, 0.28, 2.6, decay, -2).connect(out);
  const bp = filter(bag, 'bandpass', 1400, 0.7).connect(out);
  const n = noise(bag, 0.25, -10, 'pink').connect(bp);

  return {
    trigger: (t, v, p) => {
      body.envelope.decay = len(decay, p);
      n.envelope.decay = len(0.25, p);
      bp.frequency.setValueAtTime(pitch(1400, p), t);
      body.triggerAttackRelease(pitch(hz, p), len(decay, p), t, v);
      n.triggerAttackRelease(len(0.25, p), t, v);
    },
    dispose: () => bag.dispose(),
  };
};
