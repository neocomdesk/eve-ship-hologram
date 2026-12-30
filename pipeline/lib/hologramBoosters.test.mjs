import { describe, expect, it } from 'vitest';
import {
  BOOSTER_FLOATS,
  MAX_BOOSTERS,
  boosterEntries,
  boosterLook,
  boosterRows,
  boosterTextures,
  closeCells,
  flameNoise,
  glowNoise,
  lampScales,
} from './hologramBoosters.mjs';

const item = (x, y, z, extra = {}) => ({
  transform: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 20, 0, x, y, z, 1],
  ...extra,
});

describe('boosterRows', () => {
  it('keeps each booster as its frame in hull units, its shape and the engine it sits in', () => {
    const engines = [
      [0.1, 0, -0.5, 0.02],
      [-0.1, 0, -0.5, 0.02],
    ];
    const rows = boosterRows(
      [item(10, 0, -50, { atlasIndex0: 3 }), item(-10, 0, -50), item(0, 40, 0)],
      [0, 0, 0],
      100,
      engines
    );
    expect(rows).toEqual([
      [0.1, 0, -0.5, 0.02, 0, 0, 0, 0.01, 0, 0, 0, 0.2, 3, 0],
      [-0.1, 0, -0.5, 0.02, 0, 0, 0, 0.01, 0, 0, 0, 0.2, 0, 1],
      [0, 0.4, 0, 0.02, 0, 0, 0, 0.01, 0, 0, 0, 0.2, 0, -1],
    ]);
    expect(rows[0]).toHaveLength(BOOSTER_FLOATS);
  });

  it('keeps the shape of the outer flame beside the rows, one for each', () => {
    const items = [item(0, 0, 0, { atlasIndex1: 5 }), { atlasIndex1: 1 }, item(1, 0, 0)];
    expect(closeCells(items)).toEqual([5, 0]);
    expect(closeCells(undefined)).toEqual([]);
    expect(lampScales([item(0, 0, 0, { lightScale: [2] }), item(1, 0, 0)])).toEqual([2, 1]);
  });

  it('measures from the hull centre and drops items with no frame', () => {
    const rows = boosterRows([item(10, 0, 0), { atlasIndex0: 1 }], [10, 0, 0], 10, []);
    expect(rows).toHaveLength(1);
    expect(rows[0].slice(0, 3)).toEqual([0, 0, 0]);
  });

  it('carries at most MAX_BOOSTERS', () => {
    const many = Array.from({ length: MAX_BOOSTERS + 5 }, (_, i) => item(i, 0, 0));
    expect(boosterRows(many, [0, 0, 0], 100, [])).toHaveLength(MAX_BOOSTERS);
  });
});

const shape = (color, noiseFrequency = [0, 0, 0.5, 0], noiseSpeed = 2) => ({
  color,
  noiseFrequency,
  noiseSpeed,
});
const race = {
  glowScale: 10,
  symHaloScale: 8,
  haloScaleX: 35,
  haloScaleY: 2,
  glowColor: [0.1, 0.2, 0.3, 1],
  warpGlowColor: [0.3, 0.2, 0.1, 0],
  haloColor: [0.4, 0.5, 0.6, 1],
  warpHalpColor: [0.6, 0.5, 0.4, 0],
  shape0: shape([15, 8, 5, 0]),
  warpShape0: shape([9, 13, 12, 0], [0, 0, -0.25, 0], 6),
  shapeAtlasResPath: 'res:/dx9/model/booster/shape01.dds',
  gradient0ResPath: 'res:/dx9/model/booster/gradient01.dds',
  shapeAtlasHeight: 256,
  shapeAtlasCount: 8,
};

describe('boosterLook', () => {
  it("takes the race's flare sizes and colours, and its first shape for the flame", () => {
    expect(boosterLook(race)).toEqual({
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
      shape: 'res:/dx9/model/booster/shape01.dds',
      gradient: 'res:/dx9/model/booster/gradient01.dds',
    });
  });

  it('takes the class defaults for what the race leaves out, and is null with no flame maps', () => {
    const bare = boosterLook({ shapeAtlasResPath: 'res:/s.dds', gradient0ResPath: 'res:/g.dds' });
    expect(bare).toMatchObject({
      glowScale: 1,
      haloScale: [1, 1],
      glowColor: [0, 0, 0, 0],
      color: [0, 0, 0, 0],
      noise: [0, 0],
      atlas: [0, 0],
    });
    expect(boosterLook({ ...race, gradient0ResPath: '' })).toBeNull();
    expect(boosterLook(undefined)).toBeNull();
  });
});

const stirred = (color, speed, start, end) => ({
  ...shape(color, [0.1, 0.2, 0.3, 0], speed),
  noiseAmplitureStart: start,
  noiseAmplitureEnd: end,
});
const closeRace = {
  ...race,
  shape0: stirred([10, 6, 4, 0], 6, [-0.1, -0.1, -0.1, 0], [0.2, 0.2, 0.2, 0]),
  warpShape0: stirred([13, 9, 9, 0], 5, [0.1, 0.1, 0.1, 0], [0.3, 0.3, 0.3, 0]),
  shape1: stirred([4, 2, 2, 0], 7, [0, 0, 0, 0], [0.1, 0.7, 0.1, 0]),
  gradient1ResPath: 'res:/dx9/model/booster/gradient02.dds',
};

describe('the lamp of a booster', () => {
  it('is kept for a race whose boosters light the hull', () => {
    const lit = { ...race, lightRadius: 5, lightColor: [0.4, 0.3, 0.1, 1] };
    expect(boosterLook(lit).lamp).toEqual({ offset: 0, radius: 5, color: [0.4, 0.3, 0.1] });
    expect(boosterLook(race)).not.toHaveProperty('lamp');
  });
});

describe('the close flame', () => {
  it('takes both shapes with their stir, and the first shape\'s noise size for both', () => {
    expect(boosterLook(closeRace).close).toEqual({
      gradient: closeRace.gradient1ResPath,
      frequencies: [0.1, 0.2, 0.3, 0.1, 0.2, 0.3],
      shapes: [
        {
          colors: [10, 6, 4, 0, 13, 9, 9, 0],
          speeds: [6, 5],
          starts: [-0.1, -0.1, -0.1, 0.1, 0.1, 0.1],
          ends: [0.2, 0.2, 0.2, 0.3, 0.3, 0.3],
        },
        {
          colors: [4, 2, 2, 0, 0, 0, 0, 0],
          speeds: [7, 0],
          starts: [0, 0, 0, 0, 0, 0],
          ends: [0.1, 0.7, 0.1, 0, 0, 0],
        },
      ],
    });
  });

  it('is written with its files, and left out when one is missing', () => {
    const look = boosterLook(closeRace);
    const files = new Map(boosterTextures({ a: look }, 'res:/s.dds').map((path) => [path, `f:${path}`]));
    expect(files.has(closeRace.gradient1ResPath)).toBe(true);
    const from = { looks: { a: look }, sprite: 'res:/s.dds', files, glow: [], flame: [] };
    const { boosterLooks, problems } = boosterEntries({ ...from, closeNoise: 'noise' });
    expect(problems).toEqual([]);
    expect(boosterLooks.closeNoise).toBe('noise');
    expect(boosterLooks.races.a.close).toEqual({
      ...look.close,
      gradient: `f:${closeRace.gradient1ResPath}`,
    });
    const without = boosterEntries(from);
    expect(without.boosterLooks.races.a).not.toHaveProperty('close');
    expect(without.problems).toHaveLength(1);
  });
});

describe('boosterTextures and boosterEntries', () => {
  it('lists each map once and names the files in the entries', () => {
    const look = boosterLook(race);
    const sprite = 'res:/texture/particle/whitesharp.dds';
    expect(boosterTextures({ minmatar: look, amarr: look }, sprite)).toEqual([
      sprite,
      race.shapeAtlasResPath,
      race.gradient0ResPath,
    ]);
    const files = new Map([
      [sprite, 'booster-whitesharp.1'],
      [race.shapeAtlasResPath, 'booster-shape01.2'],
      [race.gradient0ResPath, 'booster-gradient01.3'],
    ]);
    const { boosterLooks, problems } = boosterEntries({
      looks: { minmatar: look },
      sprite,
      files,
      glow: [0.5],
      flame: [0.25],
    });
    expect(problems).toEqual([]);
    expect(boosterLooks).toEqual({
      sprite: 'booster-whitesharp.1',
      glowNoise: [0.5],
      flameNoise: [0.25],
      races: {
        minmatar: { ...look, shape: 'booster-shape01.2', gradient: 'booster-gradient01.3' },
      },
    });
  });

  it('leaves out a race whose maps were not converted, and every race without the sprite', () => {
    const look = boosterLook(race);
    const files = new Map([[race.shapeAtlasResPath, 'a']]);
    const sprite = 'res:/s.dds';
    const lost = boosterEntries({ looks: { minmatar: look }, sprite, files, glow: [], flame: [] });
    expect(lost.boosterLooks).toBeNull();
    expect(lost.problems).toHaveLength(1);
    files.set(sprite, 'b');
    const partial = boosterEntries({ looks: { minmatar: look }, sprite, files, glow: [], flame: [] });
    expect(partial.boosterLooks?.races).toEqual({});
    expect(partial.problems).toEqual([
      'booster race minmatar: its flame maps could not be converted, so it keeps the old engine glow',
    ]);
  });
});

const dds = (width, height, depth, bytesPerPixel, pixel) => {
  const header = Buffer.alloc(128);
  header.write('DDS ', 0, 'latin1');
  header.writeUInt32LE(height, 12);
  header.writeUInt32LE(width, 16);
  header.writeUInt32LE(depth, 24);
  header.writeUInt32LE(bytesPerPixel * 8, 88);
  const body = Buffer.alloc(width * height * Math.max(depth, 1) * bytesPerPixel);
  for (let z = 0; z < Math.max(depth, 1); z++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        body.set(pixel(x, y, z), ((z * height + y) * width + x) * bytesPerPixel);
  return Buffer.concat([header, body]);
};

describe('glowNoise', () => {
  it("reads the red of the noise map's top edge, blended with its bottom row as a wrapped sample at v = 0", () => {
    const file = dds(4, 4, 0, 4, (x, y) => [0, 0, y === 0 ? x * 50 : y === 3 ? 100 : 255, 255]);
    expect(glowNoise(file)).toEqual([0.1961, 0.2941, 0.3922, 0.4902]);
  });
});

describe('flameNoise', () => {
  it('reads the noise volume where the flame samples it, at x = y = 0, wrapped, as red, green, blue a slice', () => {
    const file = dds(2, 2, 2, 3, (x, y, z) => (x === 0 && y === 0 ? [255, 0, z * 255] : [0, 0, 0]));
    expect(flameNoise(file)).toEqual([0, 0, 0.25, 0.25, 0, 0.25]);
  });
});
