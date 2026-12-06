import { describe, expect, it } from 'vitest';
import { barsOf, createStudioStore } from './store';

const START = `BPM 120  SWING 0  MACHINE 808
BD: x...x...x...x...`;

const stepsOf = (store: ReturnType<typeof createStudioStore>, id: string) =>
  store.getState().pattern.tracks.find((t) => t.id === id)!.steps;

describe('store · texto → patrón', () => {
  it('un texto válido actualiza el patrón y se guarda tal cual lo escribiste', () => {
    const store = createStudioStore(START);
    const typed = 'bpm 90\nSD :  ....X... ....X...';
    store.getState().setText(typed);
    const s = store.getState();
    expect(s.text).toBe(typed);
    expect(s.errors).toEqual([]);
    expect(s.pattern.bpm).toBe(90);
    expect(stepsOf(store, 'SD')[4]).toBe(127);
    expect(stepsOf(store, 'BD').every((v) => v === 0)).toBe(true);
  });

  it('un texto inválido muestra errores y conserva el último patrón válido', () => {
    const store = createStudioStore(START);
    const before = store.getState().pattern;
    store.getState().setText('BD: x...x..');
    const s = store.getState();
    expect(s.text).toBe('BD: x...x..');
    expect(s.errors).toHaveLength(1);
    expect(s.pattern).toBe(before);
  });

  it('el número de compases sale del texto', () => {
    const store = createStudioStore(START);
    store.getState().setText('BD: x...............|x...............|x...............');
    expect(barsOf(store.getState().pattern)).toBe(3);
  });
});

describe('store · grilla y transporte → texto', () => {
  it('clic prende y apaga un paso y regenera el texto', () => {
    const store = createStudioStore(START);
    store.getState().toggleStep('SD', 4);
    expect(store.getState().text).toBe(`${START}\nSD: ....x...........`);
    store.getState().toggleStep('SD', 4);
    expect(store.getState().text).toBe(START);
  });

  it('shift+clic rota x → X → o → x, y sobre vacío pone acento', () => {
    const store = createStudioStore(START);
    const { cycleVelocity } = store.getState();
    cycleVelocity('BD', 0);
    expect(stepsOf(store, 'BD')[0]).toBe(127);
    cycleVelocity('BD', 0);
    expect(stepsOf(store, 'BD')[0]).toBe(50);
    cycleVelocity('BD', 0);
    expect(stepsOf(store, 'BD')[0]).toBe(100);
    cycleVelocity('BD', 1);
    expect(stepsOf(store, 'BD')[1]).toBe(127);
  });

  it('BPM, swing y máquina reescriben la cabecera; valores fuera de rango se ignoran', () => {
    const store = createStudioStore(START);
    const { setBpm, setSwing, setMachine } = store.getState();
    setBpm(96);
    setSwing(50);
    setMachine('linn');
    expect(store.getState().text.split('\n')[0]).toBe('BPM 96  SWING 50  MACHINE linn');
    setBpm(250);
    setBpm(97.5);
    setSwing(-1);
    expect(store.getState().pattern).toMatchObject({ bpm: 96, swing: 50 });
  });

  it('con errores en el texto, grilla y transporte quedan bloqueados y no pisan lo escrito', () => {
    const store = createStudioStore(START);
    store.getState().setText('BD: x..');
    store.getState().toggleStep('SD', 4);
    store.getState().setBpm(100);
    const s = store.getState();
    expect(s.text).toBe('BD: x..');
    expect(s.pattern.bpm).toBe(120);
    expect(stepsOf(store, 'SD')[4]).toBe(0);
  });

  it('editar en la grilla conserva el sonido y el mixer de la pista', () => {
    const store = createStudioStore(START);
    store.setState((s) => ({
      pattern: { ...s.pattern, tracks: s.pattern.tracks.map((t) => (t.id === 'BD' ? { ...t, gain: 0.3 } : t)) },
    }));
    store.getState().toggleStep('BD', 2);
    store.getState().setText('BD: x.x.x...x...x...');
    expect(store.getState().pattern.tracks.find((t) => t.id === 'BD')!.gain).toBe(0.3);
  });
});

describe('store · sonido por pista', () => {
  const track = (store: ReturnType<typeof createStudioStore>, id: string) =>
    store.getState().pattern.tracks.find((t) => t.id === id)!;

  it('la máquina por pista no cambia el texto y sobrevive a editar el texto', () => {
    const store = createStudioStore(START);
    store.getState().setTrackMachine('LT', 'simmons');
    expect(store.getState().text).toBe(START);
    store.getState().setText(START + '\nLT: X.x.X.x.X.x.X.x.');
    expect(track(store, 'LT').machine).toBe('simmons');
  });

  it('Simmons fuera de los toms se ignora; null vuelve a la global', () => {
    const store = createStudioStore(START);
    store.getState().setTrackMachine('BD', 'simmons');
    expect(track(store, 'BD').machine).toBeUndefined();
    store.getState().setTrackMachine('BD', '606');
    expect(track(store, 'BD').machine).toBe('606');
    store.getState().setTrackMachine('BD', null);
    expect('machine' in track(store, 'BD')).toBe(false);
  });

  it('tune y decay se limitan a su rango', () => {
    const store = createStudioStore(START);
    const { setVoiceParam } = store.getState();
    setVoiceParam('SD', 'tune', 30);
    setVoiceParam('SD', 'decay', 0.01);
    expect(track(store, 'SD').voice).toEqual({ tune: 12, decay: 0.25 });
    setVoiceParam('SD', 'tune', -3);
    expect(track(store, 'SD').voice.tune).toBe(-3);
  });

  it('se puede ajustar el sonido aunque el texto tenga errores', () => {
    const store = createStudioStore(START);
    store.getState().setText('BD: x..');
    store.getState().setVoiceParam('BD', 'decay', 1.5);
    store.getState().setTrackMachine('BD', '606');
    expect(track(store, 'BD')).toMatchObject({ machine: '606', voice: { decay: 1.5 } });
    expect(store.getState().text).toBe('BD: x..');
  });
});

describe('store · mixer y efectos', () => {
  const track = (store: ReturnType<typeof createStudioStore>, id: string) =>
    store.getState().pattern.tracks.find((t) => t.id === id)!;

  it('ganancia, pan y efectos se limitan a su rango y no tocan el texto', () => {
    const store = createStudioStore(START);
    const { setTrackLevel, setTrackFx } = store.getState();
    setTrackLevel('SD', 'gain', 9);
    setTrackLevel('SD', 'pan', -4);
    setTrackFx('SD', 'gatedVerb', 0.7);
    setTrackFx('SD', 'drive', 3);
    setTrackFx('SD', 'crush', -1);
    expect(track(store, 'SD')).toMatchObject({ gain: 1.5, pan: -1, fx: { gatedVerb: 0.7, drive: 1, crush: 0 } });
    expect(store.getState().text).toBe(START);
  });

  it('mute y solo alternan', () => {
    const store = createStudioStore(START);
    store.getState().toggleMute('BD');
    store.getState().toggleSolo('SD');
    expect(track(store, 'BD').mute).toBe(true);
    expect(track(store, 'SD').solo).toBe(true);
    store.getState().toggleMute('BD');
    expect(track(store, 'BD').mute).toBe(false);
  });

  it('el hold del gate queda entre 150 y 300 ms y sobrevive a editar el texto', () => {
    const store = createStudioStore(START);
    store.getState().setGateHold(500);
    expect(store.getState().pattern.gateHold).toBe(300);
    store.getState().setGateHold(180);
    store.getState().setText(START + '\nSD: ....X.......X...');
    expect(store.getState().pattern.gateHold).toBe(180);
  });
});
