import { STEPS_PER_BAR, TRACK_IDS, type Notation, type Step } from './types';

const SYMBOL: Record<Step, string> = { 127: 'X', 100: 'x', 50: 'o', 0: '.' };

/**
 * Escribe la notación canónica: cabecera completa, pistas en el orden de TRACK_IDS,
 * pistas vacías omitidas y compases separados por |. Acepta un Pattern (es superconjunto).
 */
export function serializeNotation(notation: Notation): string {
  const header = `BPM ${notation.bpm}  SWING ${notation.swing}  MACHINE ${notation.machine}`;

  const lines = [...notation.tracks]
    .filter((t) => t.steps.some((v) => v > 0))
    .sort((a, b) => TRACK_IDS.indexOf(a.id) - TRACK_IDS.indexOf(b.id))
    .map((t) => `${t.id}: ${barsOf(t.steps).join('|')}`);

  return [header, ...lines].join('\n');
}

function barsOf(steps: Step[]): string[] {
  const bars: string[] = [];
  for (let i = 0; i < steps.length; i += STEPS_PER_BAR) {
    bars.push(steps.slice(i, i + STEPS_PER_BAR).map((v) => SYMBOL[v]).join(''));
  }
  return bars;
}
