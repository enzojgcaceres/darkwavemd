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
} from './common';

/**
 * TR-606: seco, nervioso, post punk. Bombo corto con más ataque, caja con más ruido y menos
 * cuerpo, hats de ruido brillante y decay corto, toms de seno corto.
 * La 606 no tenía clap, rimshot, ride, cowbell ni percusión: esas pistas suenan con la 808.
 */
export const create606Voice: VoiceFactory = (id, out) => {
  const bag = new NodeBag();

  switch (id) {
    case 'BD': {
      // Seno corto con caída rápida + click de ruido para el ataque.
      const body = membrane(bag, 0.015, 5, 0.28).connect(out);
      const clickHp = filter(bag, 'highpass', 2500).connect(out);
      const click = noise(bag, 0.004, -8).connect(clickHp);
      return {
        trigger: (t, v, p) => {
          body.envelope.decay = len(0.28, p);
          body.triggerAttackRelease(pitch(56, p), len(0.28, p), t, v);
          click.triggerAttackRelease(0.004, t, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    case 'SD': {
      // Más ruido, menos cuerpo: un solo tono corto y la bordona al frente.
      const body = snap(bag, 'triangle', 0.05, -14).connect(out);
      const hp = filter(bag, 'highpass', 1200).connect(out);
      const n = noise(bag, 0.15, -2).connect(hp);
      return {
        trigger: (t, v, p) => {
          body.envelope.decay = len(0.05, p);
          n.envelope.decay = len(0.15, p);
          body.triggerAttackRelease(pitch(220, p), len(0.05, p), t, v);
          n.triggerAttackRelease(len(0.15, p), t, v);
        },
        dispose: () => bag.dispose(),
      };
    }

    case 'CH':
    case 'OH': {
      // Ruido brillante: pasaaltos alto y un realce en 10 kHz.
      const decay = id === 'CH' ? 0.035 : 0.22;
      const env = percEnv(bag, decay, id === 'CH' ? 0.01 : 0.03).connect(out);
      const peak = filter(bag, 'peaking', 10000, 1);
      peak.gain.value = 6;
      const hp = filter(bag, 'highpass', 8000);
      // El ruido corre continuo; la envolvente de amplitud es la que da forma al golpe.
      bag.add(new Tone.Noise({ type: 'white', volume: -9 })).chain(hp, peak, env).start();
      return {
        trigger: (t, v, p) => {
          hp.frequency.setValueAtTime(pitch(8000, p), t);
          env.decay = len(decay, p);
          env.triggerAttack(t, v);
        },
        choke: (t) => env.triggerRelease(t),
        dispose: () => bag.dispose(),
      };
    }

    case 'LT':
      return membraneVoice(bag, membrane(bag, 0.05, 1.3, 0.22, -2).connect(out), 100, 0.22);
    case 'MT':
      return membraneVoice(bag, membrane(bag, 0.05, 1.3, 0.2, -2).connect(out), 135, 0.2);
    case 'HT':
      return membraneVoice(bag, membrane(bag, 0.05, 1.3, 0.18, -2).connect(out), 175, 0.18);

    default:
      bag.dispose();
      return null;
  }
};
