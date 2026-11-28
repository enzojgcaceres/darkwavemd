import { useStudio } from '../state/store';
import { engine } from './engine';

/** Conecta store y motor: cada patrón nuevo va al motor y el paso que suena vuelve al store. */
export function bindEngineToStore() {
  engine.setPattern(useStudio.getState().pattern);
  const offStore = useStudio.subscribe((state, prev) => {
    if (state.pattern !== prev.pattern) engine.setPattern(state.pattern);
  });
  const offStep = engine.onStep((step) => useStudio.getState().setCurrentStep(step));
  return () => {
    offStore();
    offStep();
  };
}

export async function togglePlay() {
  const { setPlaying } = useStudio.getState();
  if (engine.isPlaying) {
    engine.stop();
    setPlaying(false);
  } else {
    await engine.play();
    setPlaying(true);
  }
}
