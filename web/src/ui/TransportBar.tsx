import { useEffect, useState } from 'react';
import { togglePlay } from '../audio/bindEngine';
import { BPM_MAX, BPM_MIN, MACHINES, STEPS_PER_BAR, SWING_MAX, SWING_MIN, type Machine } from '../pattern/types';
import { VOICE_COVERAGE } from '../pattern/voice';
import { barsOf, useStudio } from '../state/store';

export function TransportBar() {
  const playing = useStudio((s) => s.playing);
  const bpm = useStudio((s) => s.pattern.bpm);
  const swing = useStudio((s) => s.pattern.swing);
  const machine = useStudio((s) => s.pattern.machine);
  const bars = useStudio((s) => barsOf(s.pattern));
  const step = useStudio((s) => s.currentStep);
  const locked = useStudio((s) => s.errors.length > 0);
  const { setBpm, setSwing, setMachine } = useStudio.getState();

  // Borrador local del BPM: deja tipear "1", "13"… y confirma solo valores válidos.
  const [bpmDraft, setBpmDraft] = useState(String(bpm));
  useEffect(() => setBpmDraft(String(bpm)), [bpm]);

  const bar = step === null ? null : Math.floor(step / STEPS_PER_BAR) + 1;

  return (
    <header className="transport">
      <button className="play" onClick={togglePlay} aria-pressed={playing}>
        {playing ? '■ Stop' : '▶ Play'}
      </button>

      <label>
        BPM
        <input
          type="number"
          min={BPM_MIN}
          max={BPM_MAX}
          value={bpmDraft}
          disabled={locked}
          onChange={(e) => {
            setBpmDraft(e.target.value);
            setBpm(Number(e.target.value));
          }}
          onBlur={() => setBpmDraft(String(bpm))}
        />
      </label>

      <label>
        Swing
        <input
          type="range"
          min={SWING_MIN}
          max={SWING_MAX}
          value={swing}
          disabled={locked}
          onChange={(e) => setSwing(Number(e.target.value))}
        />
        <span className="value">{swing}</span>
      </label>

      <label>
        Máquina
        <select value={machine} disabled={locked} onChange={(e) => setMachine(e.target.value as Machine)}>
          {MACHINES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        {VOICE_COVERAGE[machine].length === 0 && <span className="hint">sin voces propias todavía: suena 808</span>}
      </label>

      <span className="position">{bar === null ? '— / —' : `compás ${bar} / ${bars}`}</span>
    </header>
  );
}
