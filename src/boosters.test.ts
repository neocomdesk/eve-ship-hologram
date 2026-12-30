import { describe, expect, it } from 'vitest';
import {
  BOOSTER_FLOATS,
  SPRITE_FLOATS,
  boosterLamps,
  boosterSprites,
  packBoosters,
  readBoosters,
  type BoosterLook,
} from './boosters.ts';

const look: BoosterLook = {
  glowScale: 10,
  symHaloScale: 8,
  haloScale: [35, 2],
  glowColor: [0.1, 0.2, 0.3, 1],
  warpGlowColor: [0.3, 0.2, 0.1, 0],
  haloColor: [0.4, 0.5, 0.6, 1],
  warpHaloColor: [0.6, 0.5, 0.4, 0],
  color: [15, 8, 5, 0],
  warpColor: [9, 13, 12, 0],
  noise: [0.5, 2],
  warpNoise: [-0.25, 6],
  scale: [1, 1, 1],
  atlas: [256, 8],
  shape: 'shape',
  gradient: 'gradient',
};
const shape = {
  colors: [15, 10, 6, 0, 9, 13, 12, 0],
  speeds: [6, 7],
  starts: [0, 0, 0, 1, 1, 1],
  ends: [0.1, 0.7, 0.1, 0, 0, 0],
};
const close = {
  gradient: 'outer',
  frequencies: [0.1, 0.1, 0, 0, 0, 0],
  shapes: [shape, shape] as [typeof shape, typeof shape],
};
const row = (x: number, half: number, length: number, engine = -1) => [
  x,
  0,
  -0.5,
  half,
  0,
  0,
  0,
  half / 2,
  0,
  0,
  0,
  length,
  3,
  engine,
];

describe('boosterSprites', () => {
  it("adds the game's glow, round halo and flat halo a little behind each booster", () => {
    const sprites = boosterSprites([row(0.1, 0.06, 0.2, 2)], look, 100);
    expect(sprites).toHaveLength(3 * SPRITE_FLOATS);
    const [glow, round, flat] = [0, 1, 2].map((i) =>
      Array.from(sprites.slice(i * SPRITE_FLOATS, (i + 1) * SPRITE_FLOATS))
    );
    expect(glow.slice(0, 3)).toEqual([expect.closeTo(0.1, 6), 0, expect.closeTo(-0.525, 6)]);
    expect(round![2]).toBeCloseTo(-0.53, 6);
    expect(flat![2]).toBeCloseTo(-0.5301, 6);
    expect(glow.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([0.6, 0.6]);
    expect(round!.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([0.48, 0.48]);
    expect(flat!.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([2.1, 0.12]);
    expect(glow[5]).toBeGreaterThanOrEqual(0);
    expect(glow[5]).toBeLessThan(0.7);
    expect(round![5]).toBeCloseTo(glow[5]! + 1, 5);
    expect(flat![5]).toBeCloseTo(glow[5]! + 1, 5);
    expect([glow[6], round![6], flat![6]]).toEqual([0, 1, 1]);
    expect(glow[7]).toBe(2);
  });

  it('pulls the sprites in for a booster under 3 m across', () => {
    const sprites = boosterSprites([row(0, 0.01, 0.1)], look, 100);
    expect(sprites[2]).toBeCloseTo(-0.5 - (2.5 * (1 / 3)) / 100, 6);
  });
});

describe('packBoosters', () => {
  it('lays each booster out as its frame, its atlas cell, a phase and the engine it follows', () => {
    const packed = packBoosters([row(0.1, 0.06, 0.2, 1)]);
    expect(packed).toHaveLength(16);
    expect(Array.from(packed.slice(0, 12))).toEqual(
      row(0.1, 0.06, 0.2).slice(0, 12).map((v) => Math.fround(v))
    );
    expect(packed[12]).toBe(3);
    expect(packed[13]).toBeGreaterThanOrEqual(0);
    expect(packed[13]).toBeLessThan(1);
    expect(packed[14]).toBe(1);
    expect(packed[15]).toBe(0);
    expect(packBoosters([row(0.1, 0.06, 0.2, 1)], undefined, [5])[15]).toBe(5);
  });
});

describe('boosterLamps', () => {
  const lamp = { offset: 0.5, radius: 5, color: [0.4, 0.2, 0] };
  it("lights the hull from behind each booster, as wide as it is and at half its reach when idle", () => {
    const lit = boosterLamps(
      { items: [row(0.1, 0.06, 0.2)], look: { ...look, lamp }, lampScales: [2] },
      100,
      0.5
    );
    const wanted = [0.1, 0, -0.6, 0.3, 12, 6, 0];
    expect(lit.map((value) => +value.toFixed(6))).toEqual(wanted);
  });

  it('is empty for a race with no lamp and for data without the scales', () => {
    const items = [row(0.1, 0.06, 0.2)];
    expect(boosterLamps({ items, look, lampScales: [1] }, 100, 0.5)).toEqual([]);
    expect(boosterLamps({ items, look: { ...look, lamp }, lampScales: [] }, 100, 0.5)).toEqual([]);
  });
});

describe('readBoosters', () => {
  const looks = {
    sprite: 'sprite',
    glowNoise: [0.5],
    flameNoise: [0.25, 0.5, 0.75],
    races: { minmatar: look },
  };
  it("joins the hull's boosters with the look of the race the faction wears", () => {
    const entry = { items: [row(0, 0.01, 0.1)], races: { minmatarbase: 'minmatar' } };
    expect(readBoosters(entry, looks, 'minmatarbase')).toEqual({
      items: entry.items,
      look,
      sprite: 'sprite',
      shape: 'shape',
      gradient: 'gradient',
      glowNoise: [0.5],
      flameNoise: [0.25, 0.5, 0.75],
      close: null,
      lampScales: [],
    });
  });

  it('adds the close flame when the look, the noise and the cells are all there', () => {
    const entry = {
      items: [row(0, 0.01, 0.1)],
      closeCells: [3],
      races: { minmatarbase: 'minmatar' },
    };
    const near = { ...looks, closeNoise: 'noise', races: { minmatar: { ...look, close } } };
    const read = (over: object, from: object = near) =>
      readBoosters({ ...entry, ...over }, from, 'minmatarbase');
    expect(read({ lampScales: [2] })!.lampScales).toEqual([2]);
    expect(read({})!.close).toEqual({ look: close, cells: [3], noise: 'noise', gradient: 'outer' });
    expect(read({ closeCells: [] })!.close).toBeNull();
    expect(read({}, { ...near, closeNoise: undefined })!.close).toBeNull();
    const cut = { ...close, shapes: [shape] };
    expect(read({}, { ...near, races: { minmatar: { ...look, close: cut } } })!.close).toBeNull();
  });

  it('is null when anything it needs is missing or malformed', () => {
    const entry = { items: [row(0, 0.01, 0.1)], races: { minmatarbase: 'minmatar' } };
    expect(readBoosters(entry, looks, 'amarrbase')).toBeNull();
    expect(readBoosters(undefined, looks, 'minmatarbase')).toBeNull();
    expect(readBoosters(entry, undefined, 'minmatarbase')).toBeNull();
    expect(readBoosters({ ...entry, items: [[1, 2]] }, looks, 'minmatarbase')).toBeNull();
    expect(readBoosters({ ...entry, items: [] }, looks, 'minmatarbase')).toBeNull();
    expect(row(0, 0, 0)).toHaveLength(BOOSTER_FLOATS);
  });
});
