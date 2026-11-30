import * as Tone from 'tone';
import {
  NodeBag,
  filter,
  len,
  membrane,
  membraneVoice,
  noise,
  percEnv,
  pitch,
  snap,
  type VoiceFactory,
  type VoicePool,
} from './common';

/**
 * TR-808: grave, redondo, coldwave. Seno con caída de pitch en el bombo, caja de dos osciladores
 * más ruido, banco metálico de seis cuadradas para hats y platos, toms con pitch glide.
 */

// Frecuencias del banco metálico de la 808: seis cuadradas desafinadas entre sí.
const METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800];

/** Banco metálico compartido por hats, crash y ride (uno por contexto de audio). */
function metalBank(pool: VoicePool): Tone.Gain {
  const key = '808:metal';
  let bank = pool.get(key) as Tone.Gain | undefined;
  if (!bank) {
    bank = new Tone.Gain(0.25);
    for (const frequency of METAL_FREQS) {
      new Tone.Oscillator({ frequency, type: 'square', volume: -12 }).connect(bank).start();
    }
    pool.set(key, bank);
  }
  return bank;
}

/** Voz metálica: banco → pasabanda (afinable) → [pasaaltos] → ganancia → envolvente. */
function metalVoice(
  pool: VoicePool,
  out: Tone.InputNode,
  opts: { band: number; Q: number; highpass?: number; gain: number; decay: number; release: number },
) {
  const bag = new NodeBag();
  const band = filter(bag, 'bandpass', opts.band, opts.Q);
  const gain = bag.add(new Tone.Gain(opts.gain));
  const env = percEnv(bag, opts.decay, opts.release);
  const chain: Tone.ToneAudioNode[] = [band];
  if (opts.highpass) chain.push(filter(bag, 'highpass', opts.highpass));
  metalBank(pool).chain(...chain, gain, env);
  env.connect(out);

  return {
    trigger: (t: number, v: number, p: { tune: number; decay: number }) => {
      band.frequency.setValueAtTime(pitch(opts.band, p), t);
      env.decay = len(opts.decay, p);
      env.triggerAttack(t, v);
    },
    choke: (t: number) => env.triggerRelease(t),
    dispose: () => bag.dispose(),
  };
}

export const create808Voice: VoiceFactory = (id, out, pool) => {
  const bag = new NodeBag();

  switch (id) {
    case 'BD':
      return membraneVoice(bag, membrane(bag, 0.06, 3, 0.9).connect(out), 48, 0.9);

    case 'SD': {
      const a = snap(bag, 'triangle', 0.12, -8).connect(out);
      const b = snap(bag, 'triangle', 0.08, -12).connect(out);
      const hp = filter(bag, 'highpass', 1800).connect(out);
      const n = noise(bag, 0.18, -6).connect(hp);
      return {
        trigger: (t, v, p) => {
          a.envelope.decay = len(0.12, p);
          b.envelope.decay = len(0.08, p);
          n.envelope.decay = len(0.18, p);
          a.triggerAttackRelease(pitch(185, p), len(0.12, p), t, v);
          b.triggerAttackRelease(pitch(330, p), len(0.08, p), t, v);
          n.triggerAttackRelease(len(0.18, p), t, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    case 'CL': {
      // Tres ráfagas cortas y una cola, por pasabanda: el clap de la 808.
      const bp = filter(bag, 'bandpass', 1100, 1.5).connect(out);
      const burst = noise(bag, 0.01, 8).connect(bp);
      const tail = noise(bag, 0.16, 8).connect(bp);
      return {
        trigger: (t, v, p) => {
          bp.frequency.setValueAtTime(pitch(1100, p), t);
          tail.envelope.decay = len(0.16, p);
          burst.triggerAttackRelease(0.01, t, v);
          burst.triggerAttackRelease(0.01, t + 0.011, v);
          burst.triggerAttackRelease(0.01, t + 0.022, v);
          tail.triggerAttackRelease(len(0.16, p), t + 0.033, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    case 'RS': {
      const hp = filter(bag, 'highpass', 500).connect(out);
      const low = snap(bag, 'sine', 0.03, -6).connect(hp);
      const high = snap(bag, 'sine', 0.025, -9).connect(hp);
      return {
        trigger: (t, v, p) => {
          low.envelope.decay = len(0.03, p);
          high.envelope.decay = len(0.025, p);
          low.triggerAttackRelease(pitch(455, p), len(0.03, p), t, v);
          high.triggerAttackRelease(pitch(1667, p), len(0.025, p), t, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    // A 7–10 kHz las cuadradas tienen poca energía: la ganancia compensa.
    case 'CH':
      return metalVoice(pool, out, { band: 10000, Q: 1, highpass: 7000, gain: 10, decay: 0.05, release: 0.01 });
    case 'OH':
      return metalVoice(pool, out, { band: 10000, Q: 1, highpass: 7000, gain: 10, decay: 0.45, release: 0.03 });
    case 'CY':
      return metalVoice(pool, out, { band: 6000, Q: 0.8, gain: 5, decay: 1.4, release: 0.1 });
    case 'RD':
      // La 808 no tenía ride: aproximación con banda angosta y decay medio.
      return metalVoice(pool, out, { band: 8000, Q: 3, gain: 6, decay: 0.9, release: 0.1 });

    case 'CB': {
      const bp = filter(bag, 'bandpass', 1000, 1.5);
      const env = percEnv(bag, 0.25);
      bp.connect(env);
      env.connect(out);
      const oscs = [540, 800].map((f) =>
        bag.add(new Tone.Oscillator({ frequency: f, type: 'square', volume: -10 })).connect(bp).start(),
      );
      return {
        trigger: (t, v, p) => {
          oscs[0]!.frequency.setValueAtTime(pitch(540, p), t);
          oscs[1]!.frequency.setValueAtTime(pitch(800, p), t);
          env.decay = len(0.25, p);
          env.triggerAttack(t, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    case 'LT':
      return membraneVoice(bag, membrane(bag, 0.12, 1.6, 0.5, -3).connect(out), 82, 0.5);
    case 'MT':
      return membraneVoice(bag, membrane(bag, 0.12, 1.6, 0.42, -3).connect(out), 110, 0.42);
    case 'HT':
      return membraneVoice(bag, membrane(bag, 0.12, 1.6, 0.35, -3).connect(out), 147, 0.35);

    case 'PR':
      // Percusión libre: en la 808, conga (seno corto con poco glide).
      return membraneVoice(bag, membrane(bag, 0.02, 1.3, 0.18, -4).connect(out), 330, 0.18);
  }
};
