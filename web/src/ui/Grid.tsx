import { memo } from 'react';
import { STEPS_PER_BAR, type Step, type TrackId } from '../pattern/types';
import { useStudio } from '../state/store';

const LABEL: Record<Step, string> = { 0: '', 100: 'x', 127: 'X', 50: 'o' };
const LEVEL: Record<Step, string> = { 0: 'off', 100: 'normal', 127: 'accent', 50: 'ghost' };

/** Una fila por pista; clic prende/apaga, shift+clic rota la intensidad (x → X → o). */
export function Grid() {
  const tracks = useStudio((s) => s.pattern.tracks);
  const current = useStudio((s) => s.currentStep);
  const locked = useStudio((s) => s.errors.length > 0);
  const { toggleMute, toggleSolo } = useStudio.getState();

  return (
    <section className={`grid${locked ? ' locked' : ''}`} aria-label="Grilla de pasos">
      {locked && <p className="locked-note">Corregí el texto para volver a editar la grilla.</p>}
      {tracks.map((track) => (
        <div className={`grid-row${track.mute ? ' muted' : ''}`} key={track.id}>
          <button
            className={`ms${track.mute ? ' on' : ''}`}
            onClick={() => toggleMute(track.id)}
            aria-pressed={track.mute}
            title={`Mute ${track.id}`}
          >
            M
          </button>
          <button
            className={`ms solo${track.solo ? ' on' : ''}`}
            onClick={() => toggleSolo(track.id)}
            aria-pressed={track.solo}
            title={`Solo ${track.id}`}
          >
            S
          </button>
          <span className="track-label">{track.id}</span>
          <div className="cells">
            {track.steps.map((velocity, i) => (
              <Cell
                key={i}
                trackId={track.id}
                index={i}
                velocity={velocity}
                isCurrent={current === i}
                disabled={locked}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

type CellProps = { trackId: TrackId; index: number; velocity: Step; isCurrent: boolean; disabled: boolean };

// memo: con el loop sonando solo se re-renderizan las dos columnas que cambian de "actual".
const Cell = memo(function Cell({ trackId, index, velocity, isCurrent, disabled }: CellProps) {
  const classes = [
    'cell',
    LEVEL[velocity],
    index % STEPS_PER_BAR === 0 && index > 0 ? 'bar-start' : '',
    index % 4 === 0 ? 'beat' : '',
    isCurrent ? 'current' : '',
  ].join(' ');

  return (
    <button
      className={classes}
      disabled={disabled}
      aria-label={`${trackId} paso ${index + 1}`}
      onClick={(e) => {
        const { toggleStep, cycleVelocity } = useStudio.getState();
        if (e.shiftKey) cycleVelocity(trackId, index);
        else toggleStep(trackId, index);
      }}
    >
      {LABEL[velocity]}
    </button>
  );
});
