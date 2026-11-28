import * as Tone from 'tone';
import { STEPS_PER_BAR, type Pattern } from '../pattern/types';
import { create808Kit, type VoiceKit } from './voices808';

type StepListener = (step: number | null) => void;

/**
 * Motor de audio en vivo. Un solo callback cada semicorchea en el Transport de Tone, que agenda
 * con anticipación (lookahead), así el timing no depende de React ni del hilo de UI.
 * Lee el patrón actual en cada paso: los cambios se escuchan sin reiniciar el loop.
 */
class Engine {
  private pattern: Pattern | null = null;
  private kit: VoiceKit | null = null;
  private repeatId: number | null = null;
  private nextStep = 0;
  /** Falso desde stop(): descarta pasos que Tone ya había agendado en la ventana de lookahead. */
  private running = false;
  private listeners = new Set<StepListener>();

  setPattern(pattern: Pattern) {
    this.pattern = pattern;
    if (this.kit) this.applyTransport();
  }

  get isPlaying() {
    return Tone.getTransport().state === 'started';
  }

  /** Debe llamarse desde un gesto del usuario: el navegador no deja sonar audio antes. */
  async play() {
    await Tone.start();
    const transport = Tone.getTransport();

    if (!this.kit) {
      // Limiter en el master para que la suma de voces no clipee.
      const master = new Tone.Limiter(-1).toDestination();
      this.kit = create808Kit(master);
    }
    this.applyTransport();
    if (this.repeatId === null) {
      this.repeatId = transport.scheduleRepeat(this.tick, '16n', 0);
    }
    if (transport.state === 'started') return;

    this.nextStep = 0;
    transport.position = 0;
    this.running = true;
    transport.start('+0.05');
  }

  stop() {
    this.running = false;
    const transport = Tone.getTransport();
    transport.stop();
    transport.position = 0;
    this.nextStep = 0;
    // Cancela los avisos visuales pendientes y apaga el indicador de paso.
    Tone.getDraw().cancel();
    this.emit(null);
  }

  /** Suscripción al paso que está sonando (sincronizado con el audio). Devuelve la baja. */
  onStep(listener: StepListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private applyTransport() {
    if (!this.pattern) return;
    const transport = Tone.getTransport();
    transport.bpm.value = this.pattern.bpm;
    // Swing 0–100 de la spec → 0–1 de Tone, sobre los pasos pares (semicorcheas a contratiempo).
    transport.swingSubdivision = '16n';
    transport.swing = this.pattern.swing / 100;
  }

  private tick = (time: number) => {
    const pattern = this.pattern;
    if (!pattern || !this.kit || !this.running) return;

    const length = Math.max(STEPS_PER_BAR, ...pattern.tracks.map((t) => t.steps.length));
    const step = this.nextStep % length;
    this.nextStep = step + 1;

    const anySolo = pattern.tracks.some((t) => t.solo);
    for (const track of pattern.tracks) {
      const velocity = track.steps[step] ?? 0;
      if (velocity === 0 || track.mute || (anySolo && !track.solo)) continue;
      this.kit.voices[track.id].trigger(time, velocity / 127);
    }

    // Draw ejecuta el aviso a la UI en el momento en que el paso realmente suena.
    Tone.getDraw().schedule(() => {
      if (this.running) this.emit(step);
    }, time);
  };

  private emit(step: number | null) {
    this.listeners.forEach((fn) => fn(step));
  }
}

export const engine = new Engine();
