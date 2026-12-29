import { describe, expect, it } from 'vitest';
import { siegeEntry } from './hologramSiege.mjs';

const siege = {
  bones: [1, 2],
  riders: [2],
  'rest>warp': ['up', 'out'],
  warp: ['up-held', 'out-held'],
  'warp>rest': ['down', 'in'],
};

const entry = (released, found, count, more = {}) =>
  siegeEntry({
    released: { vertices: released, lights: [], bones: [], ...more.released },
    found: { vertices: found, lights: [], bones: [], ...more.found },
    count,
    siege,
  });

describe('siegeEntry', () => {
  it('keeps a released part number for a part that moves as one', () => {
    expect(entry([1, 1, 0], [1, 1, 0], 1)).toEqual({
      from: [],
      bones: [1],
      riders: [],
      'rest>warp': ['up'],
      warp: ['up-held'],
      'warp>rest': ['down'],
      vertices: [1, 2, 0, 1],
      parts: [],
    });
  });

  it('gives a part that only moves in siege a new number past the released ones', () => {
    expect(entry([1, 0, 0], [0, 2, 0], 1)).toMatchObject({
      from: [0],
      bones: [2],
      riders: [2],
      warp: ['out-held'],
      vertices: [1, 1, 2, 1, 0, 1],
    });
  });

  it('splits a released part whose bones part ways, the larger share keeping the number', () => {
    expect(entry([1, 1, 1], [1, 1, 2], 1)).toMatchObject({
      from: [1],
      bones: [1, 2],
      riders: [2],
      warp: ['up-held', 'out-held'],
      vertices: [1, 2, 2, 1],
    });
  });

  it('leaves the number to the still share when that is the larger one', () => {
    expect(entry([1, 1, 1], [3, 3, 1], 1)).toMatchObject({
      from: [1],
      bones: [2],
      warp: ['up-held'],
      vertices: [1, 2, 2, 1],
    });
  });

  it('moves a part only its bones name, so what hangs on it follows', () => {
    const found = entry([0], [0], 1, { released: { bones: [1] }, found: { bones: [1] } });
    expect(found).toMatchObject({ from: [], bones: [1], vertices: [0, 1] });
  });

  it('writes the lights their parts when one of them moves', () => {
    const found = entry([1], [1], 1, {
      released: { lights: [0, 1] },
      found: { lights: [2, 1] },
    });
    expect(found).toMatchObject({ from: [0], lights: [2, 1, 1, 1] });
  });

  it('lets the spotlights and engines of a moving part ride it, and numbers each bone', () => {
    const found = entry([0], [0], 0, {
      released: { bones: [0, 0], cones: [0], engines: [0, 0] },
      found: { bones: [1, 0], cones: [1], engines: [0, 1] },
    });
    expect(found).toMatchObject({ from: [0], cones: [1, 1], engines: [0, 1, 1, 1], parts: [1, 0] });
  });

  it('is nothing for a ship siege does not move', () => {
    expect(entry([1, 0], [0, 0], 1)).toBeNull();
  });
});
