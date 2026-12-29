import { describe, expect, it, vi } from 'vitest';
import {
  BURST_FLOATS,
  FOG_FLOATS,
  MASK_COLOURS,
  FOG_INSTANCE_FLOATS,
  MAX_FOG_PARTICLES,
  packFog,
  readFlames,
  readFog,
  slowFrames,
  particleShedding,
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
    const looked = { ...draw([emitter(3)]), look: [0.2, 1, 0.01, 1, 0], flow: 'flow' };
    expect(readFog({ draws: [looked] })).toHaveLength(1);
    expect(readFog({ draws: [{ ...looked, look: [1, 2] }] })).toEqual([]);
    expect(readFog({ draws: [{ ...looked, glow: 'glow' }] })).toEqual([]);
    const burst = [15, 2, 0, 1, 1, 1, 1, 1, 0.5, 0];
    expect(readFog({ draws: [{ ...looked, bursts: [burst] }] })).toHaveLength(1);
    expect(readFog({ draws: [{ ...looked, bursts: [burst.slice(1)] }] })).toEqual([]);
    expect(readFog({ draws: [{ ...looked, bursts: [] }] })).toEqual([]);
  });
});

describe('readFlames', () => {
  it('reads masked flames beside motion vector ones, and drops only the malformed list', () => {
    const mask = {
      maps: ['tile', 'tile', 'shape'],
      colours: Array.from({ length: MASK_COLOURS }, () => 1),
      emitters: [emitter(2)],
    };
    const both = readFlames({ draws: [draw([emitter(1)])], masks: [mask] });
    expect([both.draws.length, both.masks.length]).toEqual([1, 1]);
    const broken = readFlames({ draws: [draw([emitter(1)])], masks: [{ ...mask, colours: [1] }] });
    expect([broken.draws.length, broken.masks.length]).toEqual([1, 0]);
    expect(readFlames(undefined)).toEqual({ draws: [], masks: [] });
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
          instance * FOG_INSTANCE_FLOATS + FOG_FLOATS,
          instance * FOG_INSTANCE_FLOATS + FOG_FLOATS + 4
        )
      );
    expect(tail(1)).toEqual([1, 2, 1, 0]);
    expect(tail(4)).toEqual([2, 3, 2, 0]);
    expect(tail(5)).toEqual([0, 1, 3, 0]);
  });

  it('carries each emitter its burst, zero for a steady one', () => {
    const burst = [15, 2, 0, 1, 1, 1, 1, 1, 0.5, 0];
    const packed = packFog([{ ...draw([emitter(1), emitter(1)]), bursts: [[], burst] }]);
    const curve = (instance: number) =>
      Array.from(
        packed.instances.slice((instance + 1) * FOG_INSTANCE_FLOATS - BURST_FLOATS).slice(0, 12)
      );
    expect(curve(0)).toEqual(Array(BURST_FLOATS).fill(0));
    expect(curve(1)).toEqual([...burst, 0, 0]);
  });

  it('never draws more than the particle cap, counting what another list carries', () => {
    const packed = packFog([draw([emitter(200), emitter(200)])]);
    expect(packed.instances.length / FOG_INSTANCE_FLOATS).toBe(MAX_FOG_PARTICLES);
    const after = packFog([draw([emitter(200)])], 100);
    expect(after.instances.length / FOG_INSTANCE_FLOATS).toBe(MAX_FOG_PARTICLES - 100);
    expect(after.groups[0]!.first).toBe(100);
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

describe('particleShedding', () => {
  it('fades the emitters out first, then the fog and flames on a later slow spell', () => {
    const gone = { emitters: vi.fn(), fog: vi.fn() };
    const shedding = particleShedding(2, gone);
    shedding.reset(true, true);
    shedding.shed(10);
    expect(shedding.left(11)).toEqual({ emitters: 0.5, fog: 1 });
    shedding.shed(11);
    expect(shedding.left(12)).toEqual({ emitters: 0, fog: 1 });
    shedding.shed(20);
    expect(shedding.left(21)).toEqual({ emitters: 0, fog: 0.5 });
    expect(shedding.left(30)).toEqual({ emitters: 0, fog: 0 });
    expect(shedding.any).toBe(false);
    shedding.left(31);
    expect(gone.emitters).toHaveBeenCalledTimes(1);
    expect(gone.fog).toHaveBeenCalledTimes(1);
  });

  it('goes straight to the fog when there are no emitters', () => {
    const shedding = particleShedding(2);
    shedding.reset(false, true);
    shedding.shed(0);
    expect(shedding.left(1)).toEqual({ emitters: 0, fog: 0.5 });
    shedding.reset(false, false);
    expect(shedding.any).toBe(false);
  });
});
