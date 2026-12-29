import { describe, expect, it } from 'vitest';
import { hazeEntries, pickHaze } from './hologramHaze.mjs';

const item = (over = {}) => ({
  position: [2, 4, 6],
  rotation: [0, 0, 0, 1],
  scaling: [2, 2, 4],
  colorType: 0,
  ...over,
});
const set = (over = {}) => ({ items: [item()], ...over });
const pick = (sets, ...rest) => pickHaze(sets, [0, 0, 0], 2, true, ...rest);

describe('pickHaze', () => {
  it("places each item in hull units with trinity's defaults for what the file leaves out", () => {
    const { items, tints } = pick([set()]);
    expect(items).toEqual([[1, 2, 3, 0, 0, 0, 1, 1, 1, 2, 6, 0.2, 2, 0, 0, 0]]);
    expect(tints).toEqual([{ type: 0, intensity: 1, saturation: 1 }]);
  });

  it('leaves out hidden groups, unlit items and the half spherical shader', () => {
    const picked = pick([
      set({ visibilityGroup: 'infested' }),
      set({ items: [item({ hazeBrightness: 0 })] }),
      set({ hazeType: 1 }),
    ]);
    expect(picked.items).toEqual([]);
    expect(picked.halfSpherical).toBe(1);
  });

  it('carries the part a skinned item rides, and drops one on a moving bone with none', () => {
    const states = [undefined, { moves: true }];
    const skinned = set({ skinned: true, items: [item({ boneIndex: 1 })] });
    expect(pick([skinned], states, [0, 3]).items[0].at(-1)).toBe(3);
  });
});

describe('hazeEntries', () => {
  it('colours each tint by the faction colour times the haze brightness', () => {
    const picks = { a: pick([set({ items: [item({ hazeBrightness: 2 })] })]) };
    const { tints } = hazeEntries(picks, [['a', 'f']], {
      f: { Primary: [0.1, 0.2, 0.3] },
    });
    expect(tints.a__f).toEqual([[0.2, 0.4, 0.6]]);
  });
});
