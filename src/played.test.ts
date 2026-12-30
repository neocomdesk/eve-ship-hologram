import { describe, expect, it } from 'vitest';
import { packEffects, type EffectDraws } from './effects.ts';
import { poseLayers, readPlayed, scaledDraws } from './played.ts';

const layer = {
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  twoSided: 1,
  clamp: 0,
  maps: ['a', 'b', 'c'],
  frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0.5, 0, 0],
  color: [1, 1, 1],
  fresnel: [1, 1, 0],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: Array.from({ length: 12 }, () => 0),
};
const entry = () => ({
  length: 2,
  times: [0, 1, 2],
  meshes: [{ vertices: Array.from({ length: 24 }, () => 0), indices: [0, 1, 2] }],
  layers: [
    {
      ...layer,
      moves: {
        fresnel: [
          [1, 0, 0],
          [1, 2, 0],
          [1, 0, 0],
        ],
        frame: [1, 2, 4].map((size) => [size, 0, 0, 0, size, 0, 0, 0, size, size, 0, 0]),
      },
    },
  ],
  flares: [],
});

describe('a played effect', () => {
  it('reads one whose moves fit its times, and nothing else', () => {
    expect(readPlayed(entry())).toMatchObject({ length: 2, times: [0, 1, 2] });
    expect(readPlayed({ ...entry(), times: [0, 1] })).toBeNull();
    expect(readPlayed({ ...entry(), length: undefined })).toBeNull();
    const short = entry();
    short.layers[0]!.moves.frame[1] = [1];
    expect(readPlayed(short)).toBeNull();
  });

  it('stands between two moments, at the size it is given', () => {
    const { draws, times } = readPlayed(entry())!;
    const { layers } = packEffects([scaledDraws(draws, 10) as EffectDraws<string>]);
    poseLayers(layers, times, 1.5);
    const [posed] = layers;
    expect(posed!.frameNow[0]).toBe(30);
    expect(posed!.origin[0]).toBe(30);
    expect(posed!.fresnel[1]).toBe(1);
    poseLayers(layers, times, 9);
    expect(posed!.frameNow[4]).toBe(40);
    expect(posed!.fresnel[1]).toBe(0);
  });

  it('slides a texture its curves slide', () => {
    const slid = entry();
    const rows = [0, 1, 2].map((time) => [0, 0, 0, time, ...Array.from({ length: 8 }, () => 0)]);
    Object.assign(slid.layers[0]!.moves, { scrolls: rows });
    const { draws, times } = readPlayed(slid)!;
    const { layers } = packEffects([draws]);
    poseLayers(layers, times, 0.5);
    expect(layers[0]!.rests[1]).toBe(0.5);
  });
});
