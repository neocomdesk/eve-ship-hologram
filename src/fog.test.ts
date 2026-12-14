import { describe, expect, it } from 'vitest';
import {
  FOG_FLOATS,
  FOG_INSTANCE_FLOATS,
  MAX_FOG_PARTICLES,
  packFog,
  readFog,
  slowFrames,
  type FogDraw,
} from './fog.ts';

const emitter = (slots: number) => [...Array.from({ length: FOG_FLOATS - 1 }, () => 0.5), slots];
const draw = (emitters: number[][]): FogDraw<string> => ({
  maps: ['smoke', 'ramp'],
  atlas: [11, 11],
  brightness: 8,
  emitters,
});

describe('readFog', () => {
  it('keeps a whole entry and drops anything malformed', () => {
    expect(readFog({ draws: [draw([emitter(3)])] })).toHaveLength(1);
    expect(readFog(undefined)).toEqual([]);
    expect(readFog({ draws: [{ ...draw([emitter(3)]), atlas: [0, 11] }] })).toEqual([]);
    expect(readFog({ draws: [draw([[1, 2, 3]])] })).toEqual([]);
    expect(readFog({ draws: [draw([emitter(0)])] })).toEqual([]);
    const still = emitter(3);
    still[20] = 0;
    expect(readFog({ draws: [draw([still])] })).toEqual([]);
    expect(readFog({ draws: [{ ...draw([emitter(3)]), maps: ['../x', 'ramp'] }] })).toEqual([]);
    expect(readFog({ draws: Array.from({ length: 17 }, () => draw([emitter(1)])) })).toEqual([]);
  });
});

describe('packFog', () => {
  it('lays one instance a slot, numbered within its emitter, a group a draw', () => {
    const packed = packFog([draw([emitter(2), emitter(3)]), draw([emitter(1)])]);
    expect(packed.instances.length).toBe(6 * FOG_INSTANCE_FLOATS);
    expect(packed.groups.map(({ first, count }) => [first, count])).toEqual([
      [0, 5],
      [5, 1],
    ]);
    const tail = (instance: number) =>
      Array.from(
        packed.instances.slice(
          (instance + 1) * FOG_INSTANCE_FLOATS - 4,
          (instance + 1) * FOG_INSTANCE_FLOATS
        )
      );
    expect(tail(1)).toEqual([1, 2, 1, 0]);
    expect(tail(4)).toEqual([2, 3, 2, 0]);
    expect(tail(5)).toEqual([0, 1, 3, 0]);
  });

  it('never draws more than the particle cap', () => {
    const packed = packFog([draw([emitter(200), emitter(200)])]);
    expect(packed.instances.length / FOG_INSTANCE_FLOATS).toBe(MAX_FOG_PARTICLES);
  });
});

describe('slowFrames', () => {
  it('says slow only after a full window averages past the limit', () => {
    const slow = slowFrames(40, 3);
    expect([slow(50), slow(50)]).toEqual([false, false]);
    expect(slow(50)).toBe(true);
    expect([slow(20), slow(20), slow(20)]).toEqual([false, false, false]);
    expect(slow(5000)).toBe(false);
  });
});
