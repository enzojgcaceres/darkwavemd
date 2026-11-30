import { describe, expect, it } from 'vitest';
import { effectiveMachine, machinesFor, soundingMachine } from './voice';

describe('máquina por pista', () => {
  it('sin override, la pista usa la máquina global', () => {
    expect(effectiveMachine({ id: 'BD' }, '606')).toBe('606');
  });

  it('el override pisa la global', () => {
    expect(effectiveMachine({ id: 'SD', machine: 'linn' }, '808')).toBe('linn');
  });

  it('Simmons solo vale en toms; en otra pista se ignora', () => {
    expect(machinesFor('LT')).toContain('simmons');
    expect(machinesFor('BD')).not.toContain('simmons');
    expect(effectiveMachine({ id: 'LT', machine: 'simmons' }, 'linn')).toBe('simmons');
    expect(effectiveMachine({ id: 'BD', machine: 'simmons' }, 'linn')).toBe('linn');
  });

  it('lo que la máquina no define suena con la 808', () => {
    expect(soundingMachine('606', 'BD')).toBe('606');
    expect(soundingMachine('606', 'CL')).toBe('808');
    expect(soundingMachine('simmons', 'HT')).toBe('simmons');
  });
});
