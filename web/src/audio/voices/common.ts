import * as Tone from 'tone';
import type { TrackId, VoiceParams } from '../../pattern/types';

/** Una voz de una pista. `velocity` en 0–1; `params` son los ajustes relativos de la pista. */
export type Voice = {
  trigger(time: number, velocity: number, params: VoiceParams): void;
  /** Corta la cola (lo usa el hat cerrado sobre el abierto). */
  choke?(time: number): void;
  dispose(): void;
};

/** Recursos compartidos entre voces de un mismo contexto de audio (por ejemplo, el banco metálico de la 808). */
export type VoicePool = Map<string, unknown>;

/** Devuelve la voz de esa pista, o null si la máquina no la define (el motor usa la 808). */
export type VoiceFactory = (id: TrackId, out: Tone.InputNode, pool: VoicePool) => Voice | null;

/** Frecuencia base ajustada por `tune` (semitonos). */
export const pitch = (hz: number, p: VoiceParams) => hz * 2 ** (p.tune / 12);

/** Duración base ajustada por `decay` (multiplicador). */
export const len = (seconds: number, p: VoiceParams) => seconds * p.decay;

/** Lleva la cuenta de los nodos de una voz para liberarlos juntos. */
export class NodeBag {
  private nodes: { dispose(): unknown }[] = [];
  add<T extends { dispose(): unknown }>(node: T): T {
    this.nodes.push(node);
    return node;
  }
  dispose() {
    this.nodes.forEach((n) => n.dispose());
    this.nodes = [];
  }
}

export function membrane(bag: NodeBag, pitchDecay: number, octaves: number, decay: number, volume = 0) {
  return bag.add(
    new Tone.MembraneSynth({
      pitchDecay,
      octaves,
      volume,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay, sustain: 0, release: 0.05 },
    }),
  );
}

export function snap(bag: NodeBag, type: 'sine' | 'triangle', decay: number, volume = 0) {
  return bag.add(
    new Tone.Synth({ volume, oscillator: { type }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 } }),
  );
}

export function noise(bag: NodeBag, decay: number, volume = 0, type: 'white' | 'pink' = 'white') {
  return bag.add(
    new Tone.NoiseSynth({ volume, noise: { type }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 } }),
  );
}

/** Envolvente percusiva: ataque instantáneo, decae sola a 0; `release` corto para el choke. */
export function percEnv(bag: NodeBag, decay: number, release = 0.02) {
  return bag.add(new Tone.AmplitudeEnvelope({ attack: 0.001, decay, sustain: 0, release }));
}

export function filter(bag: NodeBag, type: BiquadFilterType, frequency: number, Q = 1) {
  return bag.add(new Tone.Filter({ type, frequency, Q }));
}

/** Membrana con tune/decay aplicados en el disparo. */
export function membraneVoice(bag: NodeBag, synth: Tone.MembraneSynth, hz: number, decay: number): Voice {
  return {
    trigger: (t, v, p) => {
      synth.envelope.decay = len(decay, p);
      synth.triggerAttackRelease(pitch(hz, p), len(decay, p), t, v);
    },
    dispose: () => bag.dispose(),
  };
}
