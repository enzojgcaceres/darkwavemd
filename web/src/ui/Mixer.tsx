import { memo } from 'react';
import {
  DECAY_MAX,
  DECAY_MIN,
  TUNE_MAX,
  TUNE_MIN,
  type Machine,
  type Track,
  type VoiceMachine,
} from '../pattern/types';
import { effectiveMachine, machinesFor, soundingMachine } from '../pattern/voice';
import { useStudio } from '../state/store';

/**
 * Mixer por pista (plegable). Paso 1 de la Fase 2: máquina, tune y decay.
 * Ganancia, pan y efectos se suman en el paso 2. Doble clic en un slider lo vuelve a su valor neutro.
 */
export function Mixer() {
  const tracks = useStudio((s) => s.pattern.tracks);
  const globalMachine = useStudio((s) => s.pattern.machine);

  return (
    <details className="mixer" open>
      <summary>Mixer</summary>
      <table>
        <thead>
          <tr>
            <th>Pista</th>
            <th>Máquina</th>
            <th>Suena</th>
            <th>Tune</th>
            <th>Decay</th>
          </tr>
        </thead>
        <tbody>
          {tracks.map((track) => (
            <MixerRow key={track.id} track={track} globalMachine={globalMachine} />
          ))}
        </tbody>
      </table>
    </details>
  );
}

const MixerRow = memo(function MixerRow({ track, globalMachine }: { track: Track; globalMachine: Machine }) {
  const { setTrackMachine, setVoiceParam } = useStudio.getState();
  const requested = effectiveMachine(track, globalMachine);
  const sounding = soundingMachine(requested, track.id);

  return (
    <tr>
      <td>{track.id}</td>
      <td>
        <select
          value={track.machine ?? ''}
          onChange={(e) => setTrackMachine(track.id, e.target.value === '' ? null : (e.target.value as VoiceMachine))}
          aria-label={`Máquina de ${track.id}`}
        >
          <option value="">global ({globalMachine})</option>
          {machinesFor(track.id).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </td>
      <td className={sounding !== requested ? 'fallback' : ''} title={sounding !== requested ? `${requested} no tiene ${track.id}: suena 808` : ''}>
        {sounding}
      </td>
      <td>
        <input
          type="range"
          min={TUNE_MIN}
          max={TUNE_MAX}
          step={1}
          value={track.voice.tune}
          onChange={(e) => setVoiceParam(track.id, 'tune', Number(e.target.value))}
          onDoubleClick={() => setVoiceParam(track.id, 'tune', 0)}
          aria-label={`Tune de ${track.id}`}
        />
        <span className="value">{track.voice.tune > 0 ? `+${track.voice.tune}` : track.voice.tune}</span>
      </td>
      <td>
        <input
          type="range"
          min={DECAY_MIN}
          max={DECAY_MAX}
          step={0.05}
          value={track.voice.decay}
          onChange={(e) => setVoiceParam(track.id, 'decay', Number(e.target.value))}
          onDoubleClick={() => setVoiceParam(track.id, 'decay', 1)}
          aria-label={`Decay de ${track.id}`}
        />
        <span className="value">×{track.voice.decay.toFixed(2)}</span>
      </td>
    </tr>
  );
});
