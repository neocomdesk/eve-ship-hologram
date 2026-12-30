import { describe, expect, it } from 'vitest';
import { pickBanners } from './hologramBanners.mjs';

const banner = {
  usage: 1,
  position: [10, 0, 0],
  scaling: [4, 2, 2],
  boneIndex: 2,
  light: { outerScaleMultiplier: 1, innerScaleMultiplier: 0.3 },
};
const hull = (items, visibilityGroup) => ({
  sets: [{ visibilityGroup, items }],
  centre: [0, 0, 0],
  size: 10,
});

describe('pickBanners', () => {
  it('writes a logo banner in the hull frame with its part and its light', () => {
    expect(pickBanners(hull([banner]), ['primary'], [0, 0, 5])).toEqual({
      items: [[1, 1, 0, 0, 0, 0, 0, 1, 0.4, 0.2, 0.2, 0, 0, 5]],
      lights: [[1, 0, 0, 0.4, 4, 1, 1]],
      inners: [0.3],
    });
  });

  it('leaves out a set the faction does not show', () => {
    expect(pickBanners(hull([banner], 'police'), ['primary'])).toBeNull();
  });

  it('leaves out the banners the game client never gives a picture on a hull', () => {
    expect(pickBanners(hull([{ ...banner, usage: 4 }]), ['primary'])).toBeNull();
  });
});
