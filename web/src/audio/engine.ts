import * as Tone from 'tone';
import { STEPS_PER_BAR, type Pattern, type TrackId, type VoiceMachine } from '../pattern/types';
import { effectiveMachine } from '../pattern/voice';
import { createVoice, type Voice, type VoicePool } from './voices';

type StepListener = (step: number | null) => void;

/** Canal de una pista: su bus de salida y la voz de la máquina que tiene asignada. */
type Slot = { machine: VoiceMachine; voice: Voice; bus: Tone.Gain };

/** Tiempo antes de liberar una voz reemplazada, para no cortarle la cola. */
const DISPOSE_DELAY_MS = 3000;

/**
 * Motor de audio en vivo. Un solo callback cada semicorchea en el Transport de Tone, que agenda
 * con anticipación (lookahead), así el timing no depende de React ni del hilo de UI.
 * Lee el patrón actual en cada paso: los cambios se escuchan sin reiniciar el loop.
 * Cada pista tiene su canal; al cambiarle la máquina se reemplaza solo su voz.
 */
class Engine {
  private pattern: Pattern | null = null;
  private master: Tone.Limiter | null = null;
  private pool: VoicePool = new Map();
  private slots = new Map<TrackId, Slot>();
  private repeatId: number | null = null;
  private nextStep = 0;
  /** Falso desde stop(): descarta pasos que Tone ya había agendado en la ventana de lookahead. */
  private running = false;
  private listeners = new Set<StepListener>();

  setPattern(pattern: Pattern) {
    this.pattern = pattern;
    if (this.master) {
      this.applyTransport();
      this.syncVoices();
    }
  }

  get isPlaying() {
    return Tone.getTransport().state === 'started';
  }

  /** Debe llamarse desde un gesto del usuario: el navegador no deja sonar audio antes. */
  async play() {
    await Tone.start();
    const transport = Tone.getTransport();

    if (!this.master) {
      // Limiter en el master para que la suma de voces no clipee.
      this.master = new Tone.Limiter(-1).toDestination();
    }
    this.applyTransport();
    this.syncVoices();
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

  /** Crea el canal de cada pista y reemplaza la voz de las que cambiaron de máquina. */
  private syncVoices() {
    const { pattern, master } = this;
    if (!pattern || !master) return;

    for (const track of pattern.tracks) {
      const machine = effectiveMachine(track, pattern.machine);
      const slot = this.slots.get(track.id);
      if (!slot) {
        const bus = new Tone.Gain(1).connect(master);
        this.slots.set(track.id, { machine, bus, voice: createVoice(machine, track.id, bus, this.pool) });
      } else if (slot.machine !== machine) {
        const old = slot.voice;
        setTimeout(() => old.dispose(), DISPOSE_DELAY_MS);
        slot.voice = createVoice(machine, track.id, slot.bus, this.pool);
        slot.machine = machine;
      }
    }
  }

  private tick = (time: number) => {
    const pattern = this.pattern;
    if (!pattern || !this.running) return;

    const length = Math.max(STEPS_PER_BAR, ...pattern.tracks.map((t) => t.steps.length));
    const step = this.nextStep % length;
    this.nextStep = step + 1;

    const anySolo = pattern.tracks.some((t) => t.solo);
    for (const track of pattern.tracks) {
      const velocity = track.steps[step] ?? 0;
      if (velocity === 0 || track.mute || (anySolo && !track.solo)) continue;
      // El hat cerrado corta al abierto, como en las máquinas reales, aunque sean de máquinas distintas.
      if (track.id === 'CH') this.slots.get('OH')?.voice.choke?.(time);
      this.slots.get(track.id)?.voice.trigger(time, velocity / 127, track.voice);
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
