import * as Tone from 'tone';
import type { TrackId } from '../pattern/types';

/**
 * Voces 808 sintetizadas (docs/SPEC.md · «Motor de sonido»). Valores iniciales razonables:
 * el ajuste fino por oído y el resto de las máquinas son de la Fase 2.
 */
export type Voice = {
  /** `velocity` en rango 0–1. */
  trigger(time: number, velocity: number): void;
};

export type VoiceKit = { voices: Record<TrackId, Voice>; dispose(): void };

// Frecuencias del banco metálico de la 808: seis cuadradas desafinadas entre sí.
const METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800];

export function create808Kit(destination: Tone.InputNode): VoiceKit {
  const nodes: { dispose(): unknown }[] = [];
  const track = <T extends { dispose(): unknown }>(node: T): T => {
    nodes.push(node);
    return node;
  };

  // BD: seno con caída de pitch y decay largo.
  const bd = track(
    new Tone.MembraneSynth({
      pitchDecay: 0.06,
      octaves: 3,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.9, sustain: 0, release: 0.05 },
    }),
  ).connect(destination);

  // SD: dos osciladores (cuerpo) + ruido filtrado (bordona).
  const sdToneA = track(snapSynth('triangle', 0.12)).connect(destination);
  const sdToneB = track(snapSynth('triangle', 0.08)).connect(destination);
  sdToneA.volume.value = -8;
  sdToneB.volume.value = -12;
  const sdNoiseFilter = track(new Tone.Filter(1800, 'highpass')).connect(destination);
  const sdNoise = track(noise(0.18)).connect(sdNoiseFilter);
  sdNoise.volume.value = -6;

  // CL: ráfagas de ruido por pasabanda; tres golpes cortos y una cola, como el clap de la 808.
  const clFilter = track(new Tone.Filter({ frequency: 1100, type: 'bandpass', Q: 1.5 })).connect(destination);
  const clBurst = track(noise(0.01)).connect(clFilter);
  const clTail = track(noise(0.16)).connect(clFilter);
  clBurst.volume.value = 8;
  clTail.volume.value = 8;

  // RS: dos tonos muy cortos y agudos, pasaaltos.
  const rsFilter = track(new Tone.Filter(500, 'highpass')).connect(destination);
  const rsLow = track(snapSynth('sine', 0.03)).connect(rsFilter);
  const rsHigh = track(snapSynth('sine', 0.025)).connect(rsFilter);
  rsLow.volume.value = -6;
  rsHigh.volume.value = -9;

  // Banco metálico compartido por hats, crash y ride.
  const metal = track(new Tone.Gain(0.25));
  for (const freq of METAL_FREQS) {
    track(new Tone.Oscillator({ frequency: freq, type: 'square', volume: -12 })).connect(metal).start();
  }

  // CH y OH: banco por pasabanda + pasaaltos. El cerrado corta al abierto (choke), como en la 808.
  const hatBand = track(new Tone.Filter({ frequency: 10000, type: 'bandpass', Q: 1 }));
  const hatHigh = track(new Tone.Filter(7000, 'highpass'));
  // Ganancia de compensación: a 7–10 kHz las cuadradas tienen poca energía.
  const hatGain = track(new Tone.Gain(10));
  metal.chain(hatBand, hatHigh, hatGain);
  const chEnv = track(envelope(0.05, 0.01)).connect(destination);
  const ohEnv = track(envelope(0.45, 0.03)).connect(destination);
  hatGain.fan(chEnv, ohEnv);

  // CY: mismo banco, banda más baja y decay largo.
  const cyBand = track(new Tone.Filter({ frequency: 6000, type: 'bandpass', Q: 0.8 }));
  const cyEnv = track(envelope(1.4, 0.1)).connect(destination);
  const cyGain = track(new Tone.Gain(5));
  metal.chain(cyBand, cyGain, cyEnv);

  // RD: la 808 no tenía ride; aproximación con banda angosta y decay medio.
  const rdBand = track(new Tone.Filter({ frequency: 8000, type: 'bandpass', Q: 3 }));
  const rdEnv = track(envelope(0.9, 0.1)).connect(destination);
  const rdGain = track(new Tone.Gain(6));
  metal.chain(rdBand, rdGain, rdEnv);

  // CB: dos cuadradas (540 y 800 Hz) por pasabanda.
  const cbBand = track(new Tone.Filter({ frequency: 1000, type: 'bandpass', Q: 1.5 }));
  const cbEnv = track(envelope(0.25, 0.02)).connect(destination);
  cbBand.connect(cbEnv);
  for (const freq of [540, 800]) {
    track(new Tone.Oscillator({ frequency: freq, type: 'square', volume: -10 })).connect(cbBand).start();
  }

  // Toms: seno con pitch glide.
  const tom = (decay: number) =>
    track(
      new Tone.MembraneSynth({
        pitchDecay: 0.12,
        octaves: 1.6,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay, sustain: 0, release: 0.05 },
      }),
    ).connect(destination);
  const toms = [tom(0.5), tom(0.42), tom(0.35)];
  toms.forEach((t) => (t.volume.value = -3));
  const [lt, mt, ht] = toms as [Tone.MembraneSynth, Tone.MembraneSynth, Tone.MembraneSynth];

  // PR: percusión libre; en la 808, conga (seno corto con poco glide).
  const pr = track(
    new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 1.3,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.03 },
    }),
  ).connect(destination);
  pr.volume.value = -4;

  const voices: Record<TrackId, Voice> = {
    BD: { trigger: (t, v) => bd.triggerAttackRelease(48, 0.9, t, v) },
    SD: {
      trigger: (t, v) => {
        sdToneA.triggerAttackRelease(185, 0.12, t, v);
        sdToneB.triggerAttackRelease(330, 0.08, t, v);
        sdNoise.triggerAttackRelease(0.18, t, v);
      },
    },
    CL: {
      trigger: (t, v) => {
        clBurst.triggerAttackRelease(0.01, t, v);
        clBurst.triggerAttackRelease(0.01, t + 0.011, v);
        clBurst.triggerAttackRelease(0.01, t + 0.022, v);
        clTail.triggerAttackRelease(0.16, t + 0.033, v);
      },
    },
    RS: {
      trigger: (t, v) => {
        rsLow.triggerAttackRelease(455, 0.03, t, v);
        rsHigh.triggerAttackRelease(1667, 0.025, t, v);
      },
    },
    CH: {
      trigger: (t, v) => {
        ohEnv.triggerRelease(t);
        chEnv.triggerAttack(t, v);
      },
    },
    OH: { trigger: (t, v) => ohEnv.triggerAttack(t, v) },
    LT: { trigger: (t, v) => lt.triggerAttackRelease(82, 0.5, t, v) },
    MT: { trigger: (t, v) => mt.triggerAttackRelease(110, 0.42, t, v) },
    HT: { trigger: (t, v) => ht.triggerAttackRelease(147, 0.35, t, v) },
    CY: { trigger: (t, v) => cyEnv.triggerAttack(t, v) },
    RD: { trigger: (t, v) => rdEnv.triggerAttack(t, v) },
    CB: { trigger: (t, v) => cbEnv.triggerAttack(t, v) },
    PR: { trigger: (t, v) => pr.triggerAttackRelease(330, 0.18, t, v) },
  };

  return {
    voices,
    dispose: () => nodes.forEach((n) => n.dispose()),
  };
}

/** Envolvente percusiva: ataque instantáneo, decae a 0 sola; `release` corto para el choke. */
function envelope(decay: number, release: number) {
  return new Tone.AmplitudeEnvelope({ attack: 0.001, decay, sustain: 0, release });
}

function snapSynth(type: 'sine' | 'triangle', decay: number) {
  return new Tone.Synth({
    oscillator: { type },
    envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 },
  });
}

function noise(decay: number) {
  return new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 },
  });
}
