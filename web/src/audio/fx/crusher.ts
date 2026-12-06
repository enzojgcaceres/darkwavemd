import * as Tone from 'tone';

/**
 * Bitcrush propio: reduce bits (cuantización) y frecuencia de muestreo (sample & hold).
 * El BitCrusher de Tone solo reduce bits; la spec pide las dos cosas para emular las máquinas
 * digitales tempranas. Corre en un AudioWorklet, así funciona igual en el render offline (Fase 3).
 */
const PROCESSOR_NAME = 'darkwave-crusher';

const PROCESSOR_SOURCE = `
class CrusherProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bits', defaultValue: 16, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
      { name: 'hold', defaultValue: 1, minValue: 1, maxValue: 64, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.phase = 0;
    this.held = [];
  }
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    const quantum = Math.pow(0.5, parameters.bits[0] - 1);
    const hold = Math.max(1, Math.round(parameters.hold[0]));
    const frames = output[0] ? output[0].length : 0;
    for (let ch = 0; ch < output.length; ch++) {
      const inp = input[ch];
      const out = output[ch];
      if (!inp) { out.fill(0); continue; }
      let held = this.held[ch] || 0;
      for (let i = 0; i < frames; i++) {
        if ((this.phase + i) % hold === 0) held = quantum * Math.round(inp[i] / quantum);
        out[i] = held;
      }
      this.held[ch] = held;
    }
    this.phase = (this.phase + frames) % 3628800;
    return true;
  }
}
registerProcessor('${PROCESSOR_NAME}', CrusherProcessor);
`;

const loaded = new WeakMap<object, Promise<void>>();

/**
 * Carga el procesador en el contexto (una vez por contexto). Se usa el AudioWorklet del contexto
 * directamente: addAudioWorkletModule de Tone guarda un solo módulo por contexto e ignora los siguientes.
 */
export function loadCrusher(context: Tone.BaseContext = Tone.getContext()): Promise<void> {
  const raw = context.rawContext as BaseAudioContext;
  let promise = loaded.get(raw);
  if (!promise) {
    const url = URL.createObjectURL(new Blob([PROCESSOR_SOURCE], { type: 'application/javascript' }));
    promise = raw.audioWorklet.addModule(url);
    loaded.set(raw, promise);
  }
  return promise;
}

/** Insert de bitcrush. `amount` 0–1: de 16 bits a 4 bits y de la frecuencia original a ~1/12. */
export class Crusher {
  readonly node: AudioWorkletNode;
  private context: Tone.BaseContext;

  constructor(context: Tone.BaseContext = Tone.getContext()) {
    this.context = context;
    this.node = context.createAudioWorkletNode(PROCESSOR_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    });
  }

  set amount(amount: number) {
    const a = Math.min(1, Math.max(0, amount));
    const now = this.context.currentTime;
    this.node.parameters.get('bits')?.setValueAtTime(16 - 12 * a, now);
    this.node.parameters.get('hold')?.setValueAtTime(1 + Math.round(11 * a ** 1.5), now);
  }

  dispose() {
    this.node.disconnect();
  }
}
