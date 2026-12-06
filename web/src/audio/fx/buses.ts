import * as Tone from 'tone';

/**
 * Reverb gateada (docs/SPEC.md · «Efectos por pista»): reverb larga seguida de un gate que se abre
 * con cada golpe de las pistas que envían y se cierra de golpe después del hold. Es un bus compartido,
 * como se hacía en los 80 con un solo equipo sobre caja y toms.
 * El gate se agenda en tiempo de audio (no detecta nivel), así es exacto y funciona igual offline.
 */
export class GatedVerbBus {
  readonly input: Tone.Gain;
  readonly ready: Promise<void>;
  private gate: Tone.Gain;
  private nodes: { dispose(): unknown }[];

  constructor(destination: Tone.InputNode) {
    this.input = new Tone.Gain(1);
    // Sin graves en la reverb: el bombo no la embarra.
    const highpass = new Tone.Filter(250, 'highpass');
    const reverb = new Tone.Reverb({ decay: 2.4, preDelay: 0.006, wet: 1 });
    this.gate = new Tone.Gain(0);
    this.input.chain(highpass, reverb, this.gate);
    this.gate.connect(destination);
    this.ready = reverb.ready;
    this.nodes = [this.input, highpass, reverb, this.gate];
  }

  /** Abre el gate en `time`, lo sostiene `holdMs` y lo cierra en ~12 ms. */
  trigger(time: number, holdMs: number) {
    const gain = this.gate.gain;
    const close = time + holdMs / 1000;
    gain.cancelScheduledValues(time);
    gain.setValueAtTime(1, time);
    gain.setValueAtTime(1, close);
    gain.linearRampToValueAtTime(0, close + 0.012);
  }

  dispose() {
    this.nodes.forEach((n) => n.dispose());
  }
}

/** Chorus estéreo en bus, para el brillo de la cold wave en hats y caja. */
export class ChorusBus {
  readonly input: Tone.Gain;
  private nodes: { dispose(): unknown }[];

  constructor(destination: Tone.InputNode) {
    this.input = new Tone.Gain(1);
    const chorus = new Tone.Chorus({ frequency: 0.7, delayTime: 4, depth: 0.6, spread: 180, wet: 1 }).start();
    this.input.connect(chorus);
    chorus.connect(destination);
    this.nodes = [this.input, chorus];
  }

  dispose() {
    this.nodes.forEach((n) => n.dispose());
  }
}
