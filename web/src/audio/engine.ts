import * as Tone from 'tone';
import {
  DEFAULT_GATE_HOLD,
  STEPS_PER_BAR,
  type Pattern,
  type Track,
  type TrackId,
  type VoiceMachine,
} from '../pattern/types';
import { effectiveMachine } from '../pattern/voice';
import { ChorusBus, GatedVerbBus } from './fx/buses';
import { Crusher, loadCrusher } from './fx/crusher';
import { createVoice, type Voice, type VoicePool } from './voices';

type StepListener = (step: number | null) => void;

/**
 * Canal de una pista:
 *   voz → bus → [drive] → [crush] → nivel → pan → master
 *                                             └→ envío reverb gateada / envío chorus
 * drive y crush solo existen mientras su valor es mayor que 0.
 */
type Slot = {
  machine: VoiceMachine;
  voice: Voice;
  bus: Tone.Gain;
  drive: Tone.Distortion | null;
  crush: Crusher | null;
  level: Tone.Gain;
  panner: Tone.Panner;
  verbSend: Tone.Gain;
  chorusSend: Tone.Gain;
};

type Buses = { master: Tone.Limiter; verb: GatedVerbBus; chorus: ChorusBus };

/** Tiempo antes de liberar una voz o un insert reemplazado, para no cortarle la cola. */
const DISPOSE_DELAY_MS = 3000;
/** Rampa de los cambios del mixer: evita clics al mover un control con el loop sonando. */
const RAMP = 0.02;

/**
 * Motor de audio en vivo. Un solo callback cada semicorchea en el Transport de Tone, que agenda
 * con anticipación (lookahead), así el timing no depende de React ni del hilo de UI.
 * Lee el patrón actual en cada paso: los cambios se escuchan sin reiniciar el loop.
 */
class Engine {
  private pattern: Pattern | null = null;
  private buses: Buses | null = null;
  private initializing: Promise<void> | null = null;
  private pool: VoicePool = new Map();
  private slots = new Map<TrackId, Slot>();
  private repeatId: number | null = null;
  private nextStep = 0;
  /** Falso desde stop(): descarta pasos que Tone ya había agendado en la ventana de lookahead. */
  private running = false;
  private listeners = new Set<StepListener>();

  setPattern(pattern: Pattern) {
    this.pattern = pattern;
    if (this.buses) {
      this.applyTransport();
      this.syncTracks();
    }
  }

  get isPlaying() {
    return Tone.getTransport().state === 'started';
  }

  /** Debe llamarse desde un gesto del usuario: el navegador no deja sonar audio antes. */
  async play() {
    await Tone.start();
    await this.init();
    const transport = Tone.getTransport();

    this.applyTransport();
    this.syncTracks();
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

  /** Master y buses de efectos, una sola vez. Espera la reverb (genera su respuesta) y el worklet. */
  private init() {
    this.initializing ??= (async () => {
      // Limiter en el master para que la suma de voces y efectos no clipee.
      const master = new Tone.Limiter(-1).toDestination();
      const verb = new GatedVerbBus(master);
      const chorus = new ChorusBus(master);
      await Promise.all([verb.ready, loadCrusher()]);
      this.buses = { master, verb, chorus };
    })();
    return this.initializing;
  }

  private applyTransport() {
    if (!this.pattern) return;
    const transport = Tone.getTransport();
    transport.bpm.value = this.pattern.bpm;
    // Swing 0–100 de la spec → 0–1 de Tone, sobre los pasos pares (semicorcheas a contratiempo).
    transport.swingSubdivision = '16n';
    transport.swing = this.pattern.swing / 100;
  }

  /** Crea el canal de cada pista y aplica máquina, nivel, pan y efectos del patrón actual. */
  private syncTracks() {
    const { pattern, buses } = this;
    if (!pattern || !buses) return;

    for (const track of pattern.tracks) {
      const machine = effectiveMachine(track, pattern.machine);
      let slot = this.slots.get(track.id);
      if (!slot) {
        slot = this.createSlot(track, machine, buses);
        this.slots.set(track.id, slot);
      } else if (slot.machine !== machine) {
        const old = slot.voice;
        setTimeout(() => old.dispose(), DISPOSE_DELAY_MS);
        slot.voice = createVoice(machine, track.id, slot.bus, this.pool);
        slot.machine = machine;
      }
      this.applyMix(slot, track);
    }
  }

  private createSlot(track: Track, machine: VoiceMachine, buses: Buses): Slot {
    const bus = new Tone.Gain(1);
    const level = new Tone.Gain(track.gain);
    const panner = new Tone.Panner(track.pan);
    const verbSend = new Tone.Gain(0).connect(buses.verb.input);
    const chorusSend = new Tone.Gain(0).connect(buses.chorus.input);
    level.connect(panner);
    panner.fan(buses.master, verbSend, chorusSend);
    bus.connect(level);
    const voice = createVoice(machine, track.id, bus, this.pool);
    return { machine, voice, bus, drive: null, crush: null, level, panner, verbSend, chorusSend };
  }

  private applyMix(slot: Slot, track: Track) {
    slot.level.gain.rampTo(track.gain, RAMP);
    slot.panner.pan.rampTo(track.pan, RAMP);
    slot.verbSend.gain.rampTo(track.fx.gatedVerb, RAMP);
    slot.chorusSend.gain.rampTo(track.fx.chorus, RAMP);

    const wantDrive = track.fx.drive > 0;
    const wantCrush = track.fx.crush > 0;
    if (wantDrive !== (slot.drive !== null) || wantCrush !== (slot.crush !== null)) {
      this.rewireInserts(slot, wantDrive, wantCrush);
    }
    if (slot.drive) slot.drive.distortion = 0.1 + 0.7 * track.fx.drive;
    if (slot.crush) slot.crush.amount = track.fx.crush;
  }

  /** Arma bus → [drive] → [crush] → nivel con los inserts que hacen falta. */
  private rewireInserts(slot: Slot, wantDrive: boolean, wantCrush: boolean) {
    const oldDrive = slot.drive;
    const oldCrush = slot.crush;
    slot.bus.disconnect();
    oldDrive?.disconnect();
    oldCrush?.node.disconnect();

    slot.drive = wantDrive ? (oldDrive ?? new Tone.Distortion({ distortion: 0.1, oversample: '2x', wet: 1 })) : null;
    slot.crush = wantCrush ? (oldCrush ?? new Crusher()) : null;
    if (oldDrive && !slot.drive) setTimeout(() => oldDrive.dispose(), DISPOSE_DELAY_MS);
    if (oldCrush && !slot.crush) oldCrush.dispose();

    const chain: Tone.InputNode[] = [slot.bus];
    if (slot.drive) chain.push(slot.drive);
    if (slot.crush) chain.push(slot.crush.node);
    chain.push(slot.level);
    Tone.connectSeries(...chain);
  }

  private tick = (time: number) => {
    const { pattern, buses } = this;
    if (!pattern || !buses || !this.running) return;

    const length = Math.max(STEPS_PER_BAR, ...pattern.tracks.map((t) => t.steps.length));
    const step = this.nextStep % length;
    this.nextStep = step + 1;

    const anySolo = pattern.tracks.some((t) => t.solo);
    let openGate = false;
    for (const track of pattern.tracks) {
      const velocity = track.steps[step] ?? 0;
      if (velocity === 0 || track.mute || (anySolo && !track.solo)) continue;
      // El hat cerrado corta al abierto, como en las máquinas reales, aunque sean de máquinas distintas.
      if (track.id === 'CH') this.slots.get('OH')?.voice.choke?.(time);
      this.slots.get(track.id)?.voice.trigger(time, velocity / 127, track.voice);
      if (track.fx.gatedVerb > 0) openGate = true;
    }
    if (openGate) buses.verb.trigger(time, pattern.gateHold ?? DEFAULT_GATE_HOLD);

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
