import { memo } from 'react';
import {
  DECAY_MAX,
  DECAY_MIN,
  DEFAULT_GATE_HOLD,
  GAIN_MAX,
  GATE_HOLD_MAX,
  GATE_HOLD_MIN,
  PAN_MAX,
  PAN_MIN,
  TUNE_MAX,
  TUNE_MIN,
  type Machine,
  type Track,
  type TrackFx,
  type VoiceMachine,
} from '../pattern/types';
import { effectiveMachine, machinesFor, soundingMachine } from '../pattern/voice';
import { useStudio } from '../state/store';

/**
 * Mixer por pista (plegable): máquina, voz (tune, decay), nivel, pan y efectos.
 * Mute y solo están junto a cada fila de la grilla. Doble clic en un slider lo vuelve a su valor neutro.
 */
export function Mixer() {
  const tracks = useStudio((s) => s.pattern.tracks);
  const globalMachine = useStudio((s) => s.pattern.machine);
  const gateHold = useStudio((s) => s.pattern.gateHold ?? DEFAULT_GATE_HOLD);
  const setGateHold = useStudio((s) => s.setGateHold);

  return (
    <details className="mixer" open>
      <summary>Mixer</summary>
      <div className="mixer-global">
        <span>Hold del gate</span>
        <Slider
          label="Hold del gate"
          min={GATE_HOLD_MIN}
          max={GATE_HOLD_MAX}
          step={5}
          value={gateHold}
          neutral={DEFAULT_GATE_HOLD}
          onChange={setGateHold}
          format={(v) => `${v} ms`}
        />
        <span className="dim">cuánto suena la reverb gateada antes de cortarse</span>
      </div>
      <div className="mixer-scroll">
        <table>
          <thead>
            <tr>
              <th>Pista</th>
              <th>Máquina</th>
              <th>Suena</th>
              <th>Tune</th>
              <th>Decay</th>
              <th>Nivel</th>
              <th>Pan</th>
              <th title="Envío a la reverb gateada">Verb gate</th>
              <th title="Envío al chorus">Chorus</th>
              <th title="Bitcrush: menos bits y menos frecuencia de muestreo">Crush</th>
              <th title="Saturación">Drive</th>
            </tr>
          </thead>
          <tbody>
            {tracks.map((track) => (
              <MixerRow key={track.id} track={track} globalMachine={globalMachine} />
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const FX_COLUMNS: (keyof TrackFx)[] = ['gatedVerb', 'chorus', 'crush', 'drive'];

const MixerRow = memo(function MixerRow({ track, globalMachine }: { track: Track; globalMachine: Machine }) {
  const { setTrackMachine, setVoiceParam, setTrackLevel, setTrackFx } = useStudio.getState();
  const requested = effectiveMachine(track, globalMachine);
  const sounding = soundingMachine(requested, track.id);
  const id = track.id;

  return (
    <tr className={track.mute ? 'muted' : ''}>
      <td>{id}</td>
      <td>
        <select
          value={track.machine ?? ''}
          onChange={(e) => setTrackMachine(id, e.target.value === '' ? null : (e.target.value as VoiceMachine))}
          aria-label={`Máquina de ${id}`}
        >
          <option value="">global ({globalMachine})</option>
          {machinesFor(id).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </td>
      <td
        className={sounding !== requested ? 'fallback' : ''}
        title={sounding !== requested ? `${requested} no tiene ${id}: suena 808` : ''}
      >
        {sounding}
      </td>
      <td>
        <Slider
          label={`Tune de ${id}`}
          min={TUNE_MIN}
          max={TUNE_MAX}
          step={1}
          value={track.voice.tune}
          neutral={0}
          onChange={(v) => setVoiceParam(id, 'tune', v)}
          format={(v) => (v > 0 ? `+${v}` : `${v}`)}
        />
      </td>
      <td>
        <Slider
          label={`Decay de ${id}`}
          min={DECAY_MIN}
          max={DECAY_MAX}
          step={0.05}
          value={track.voice.decay}
          neutral={1}
          onChange={(v) => setVoiceParam(id, 'decay', v)}
          format={(v) => `×${v.toFixed(2)}`}
        />
      </td>
      <td>
        <Slider
          label={`Nivel de ${id}`}
          min={0}
          max={GAIN_MAX}
          step={0.01}
          value={track.gain}
          neutral={1}
          onChange={(v) => setTrackLevel(id, 'gain', v)}
          format={formatDb}
        />
      </td>
      <td>
        <Slider
          label={`Pan de ${id}`}
          min={PAN_MIN}
          max={PAN_MAX}
          step={0.05}
          value={track.pan}
          neutral={0}
          onChange={(v) => setTrackLevel(id, 'pan', v)}
          format={formatPan}
        />
      </td>
      {FX_COLUMNS.map((fx) => (
        <td key={fx}>
          <Slider
            label={`${fx} de ${id}`}
            min={0}
            max={1}
            step={0.01}
            value={track.fx[fx]}
            neutral={0}
            onChange={(v) => setTrackFx(id, fx, v)}
            format={(v) => (v === 0 ? '—' : `${Math.round(v * 100)}%`)}
          />
        </td>
      ))}
    </tr>
  );
});

type SliderProps = {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  neutral: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
};

function Slider({ label, min, max, step, value, neutral, onChange, format }: SliderProps) {
  return (
    <span className="slider">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(neutral)}
        aria-label={label}
      />
      <span className="value">{format(value)}</span>
    </span>
  );
}

function formatDb(gain: number) {
  if (gain === 0) return '−∞';
  const db = 20 * Math.log10(gain);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)}`;
}

function formatPan(pan: number) {
  if (Math.abs(pan) < 0.025) return 'C';
  return `${pan < 0 ? 'L' : 'R'}${Math.round(Math.abs(pan) * 100)}`;
}
