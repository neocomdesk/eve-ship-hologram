import { describe, expect, it } from 'vitest';
import { emitterFiles, readEmitters, withEmitterMaps } from './emitters.ts';

const gpu = {
  kind: 'gpu',
  rate: 10,
  slots: 20,
  life: [1, 2],
  at: [0, 0, 0],
  direction: [0, 1, 0],
  cone: [0, 1],
  radius: 1,
  speed: [1, 2],
  sizes: [1, 2, 3],
  variance: 0,
  colours: Array<number>(16).fill(1),
  exponent: 0.5,
  tile: 1,
  stretch: 0,
  drag: 0,
  gravity: 0,
  turbulence: [0, 1],
  maps: ['atlas', 'noise'],
};
const entry = (...emitters: unknown[]) => ({ centre: [0, 0, 0], size: 2, emitters });

describe('readEmitters', () => {
  it('keeps each whole emitter and drops the malformed one beside it', () => {
    const bad = [
      { ...gpu, maps: ['../x', 'noise'] },
      { ...gpu, rate: 0 },
      { ...gpu, colours: [1] },
      { ...gpu, kind: 'other' },
      { ...gpu, slots: 1e6 },
    ];
    expect(readEmitters(entry(gpu, ...bad)).emitters).toEqual([gpu]);
    expect(readEmitters(undefined).emitters).toEqual([]);
    expect(readEmitters({ ...entry(gpu), size: 0 }).emitters).toEqual([]);
  });

  it('drops an emitter whose texture did not load', () => {
    const set = readEmitters(entry(gpu));
    expect(emitterFiles(set)).toEqual(['atlas', 'noise']);
    expect(withEmitterMaps(set, (file) => (file === 'atlas' ? 1 : null)).emitters).toEqual([]);
    expect(withEmitterMaps(set, () => 1).emitters[0]?.maps).toEqual([1, 1]);
  });
});
