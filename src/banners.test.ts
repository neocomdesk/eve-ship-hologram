import { describe, expect, it } from 'vitest';
import { BANNER_VERTEX_FLOATS, bannerGeometry, bannerLights, logoUrls, readBanners } from './banners.ts';
import { MAX_POINT_LIGHTS, packPointLights } from './pointLights.ts';

const look = {
  maps: ['noise', 'pulse', 'lace'],
  layer1: [1.5, 1.5, 0, 0],
  layer2: [1, 1, 0, 0],
  scroll: [10, 0, 1, -0.3],
  color: [1, 1, 1],
};
const flat = [1, 0, 0, 0, 0, 0, 0, 1, 2, 4, 1, 0, 0, 3];

describe('readBanners', () => {
  it('reads a hull entry and drops rows of another shape', () => {
    const read = readBanners(look, { items: [flat, [1, 2]], lights: [] });
    expect(read?.items).toEqual([flat]);
  });

  it('gives a light no glowing core when the files were built without one', () => {
    const light = [0, 0, 0, 0.5, 10, 1, 1];
    const core = (inners?: number[]) =>
      readBanners(look, { items: [flat], lights: [light], inners })?.inners;
    expect(core([0.3])).toEqual([0.3]);
    expect(core()).toEqual([0]);
    expect(core([0.3, 0.3])).toEqual([0]);
  });

  it('is null without the shared look or without items', () => {
    expect(readBanners(undefined, { items: [flat] })).toBeNull();
    expect(readBanners(look, undefined)).toBeNull();
  });
});

describe('logoUrls', () => {
  it('names only the logos of the ids given, alliance first', () => {
    expect(logoUrls({ corporationId: 7 })).toEqual([
      null,
      'https://images.evetech.net/corporations/7/logo?size=512',
    ]);
  });
});

describe('bannerGeometry', () => {
  it('lays a flat banner with its top left corner first and keeps its part', () => {
    const { data, runs } = bannerGeometry([flat]);
    expect(runs).toEqual([
      { usage: 0, first: 0, count: 0 },
      { usage: 1, first: 0, count: 6 },
    ]);
    expect(Array.from(data.slice(0, BANNER_VERTEX_FLOATS))).toEqual([-1, 2, 0, 0, 0, 1, 0, 0, 3]);
  });

  it('bends a curved banner in steps of five degrees with its edges at full width', () => {
    const curved = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 90, 0, 0];
    const { data, runs } = bannerGeometry([curved]);
    expect(runs[0]!.count).toBe(19 * 6);
    expect(data[0]).toBeCloseTo(-0.5);
    expect(data[2]).toBeLessThan(0);
  });
});

describe('bannerLights', () => {
  const light = [0, 0, 0, 0.5, 10, 1, 1];

  it('takes the average colour of the logo its banner wears', () => {
    expect(bannerLights({ lights: [light], inners: [0.3] }, [null, [0.5, 0.25, 0, 1]])).toEqual({
      lights: [[0, 0, 0, 0.5, 5, 2.5, 0]],
      inners: [0.3],
    });
  });

  it('casts nothing without that logo or from a clear one', () => {
    const lit = { lights: [light], inners: [0.3] };
    const none = { lights: [], inners: [] };
    expect(bannerLights(lit, [[1, 1, 1, 1], null])).toEqual(none);
    expect(bannerLights(lit, [null, [1, 1, 1, 0]])).toEqual(none);
  });

  it('fills only the room the hull lights leave', () => {
    const hull = Array.from({ length: MAX_POINT_LIGHTS }, () => [0, 0, 0, 1, 1, 1, 1]).flat();
    const full = packPointLights(hull, null, null, null, [0, 0, 0, 1, 9, 9, 9]);
    expect(full.count).toBe(MAX_POINT_LIGHTS);
    expect(Math.max(...full.hues)).toBe(1);
  });
});
