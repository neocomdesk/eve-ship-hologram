import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodySource, withBody } from './bodies.ts';
import { paintSource } from './paints.ts';
import { readHologram } from './ships.ts';
import type { SkinIndex, SkinSource } from './skin.ts';

const TENGU = 29984;
const BASE = 'https://ships.example/v3/';
const SHIPS = {
  types: { [TENGU]: 'csc1_t3', 587: 'mf4_t1' },
  hulls: {
    csc1_t3: { mesh: 'csc1_t3.a', normalMaps: ['1.a'] },
    mf4_t1: { mesh: 'mf4_t1.a', normalMaps: [] },
  },
  bodies: { csc1_t3: 'csc1_t3.list' },
};
const LIST = {
  subsystems: { 1: [1, 2], 2: [2, 1], 3: [3, 3], 4: [4, 1], 5: [1, 1], 99: [4, 3] },
  bodies: { 2131: { mesh: 'csc1_t3_2131.b', normalMaps: ['2.b'], look: 'csc1_t3_2131.c' } },
};
const LOOK = {
  hulls: { csc1_t3_2131: ['x', 'y'] },
  shapes: { csc1_t3_2131: [1] },
  paints: {
    7: {
      parts: { csc1_t3_2131__caldaribase: ['p', 'q'] },
      normals: { p: 'np' },
      hulls: { csc1_t3_2131: [[1, 2, 3, 4, 5, 6, 7, 8, 9]] },
    },
  },
};
const INDEX = {
  types: { [TENGU]: ['csc1_t3', 'caldaribase'], 587: ['mf4_t1', 'minmatarbase'] },
  hulls: { csc1_t3: ['a'], mf4_t1: ['b'] },
  factions: {},
  paints: 'index.p',
} as unknown as SkinIndex;

const files: Record<string, unknown> = {
  'bodies/csc1_t3.list.json': LIST,
  'bodies/csc1_t3_2131.c.json': LOOK,
  'paints/index.p.json': { types: { [TENGU]: [[1, 'Red', 7]] }, files: { 7: '7.p' } },
  'paints/7.p.json': {
    parts: { csc1_t3__caldaribase: ['m'] },
    normals: { m: 'nm' },
    pattern: {
      layers: [{ mask: 'k', modes: [0, 0], source: 0, targets: [1, 1, 1, 1], material: null }],
      hulls: { csc1_t3: [[0, 0, 0, 0, 0, 0, 0, 0, 0]] },
    },
  },
};
const fetched = vi.fn(async (url: string) => {
  const found = files[url.slice(BASE.length)];
  return { ok: found !== undefined, status: found ? 200 : 404, json: async () => found };
});
const skins: SkinSource = { base: BASE, index: async () => INDEX, hold: () => () => {} };
const ships = readHologram(SHIPS, { baseUrl: BASE });

beforeEach(() => {
  fetched.mockClear();
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => vi.unstubAllGlobals());

describe('bodySource', () => {
  it('takes the body the four fitted subsystems make, in any order', async () => {
    const bodyOf = bodySource(skins);
    const body = await bodyOf(ships, TENGU, [4, 2, 3, 1]);
    expect(body.name).toBe('csc1_t3_2131');
    expect(body.ships.ship(TENGU)).toEqual({
      mesh: `${BASE}hulls/csc1_t3_2131.b.hull`,
      normalMaps: [`${BASE}normals/2.b.webp`],
    });
    expect(await bodyOf(ships, TENGU, [1, 2, 3, 4])).toBe(body);
    const index = await body.skins.index();
    expect(index?.types[TENGU]).toEqual(['csc1_t3_2131', 'caldaribase']);
    expect(index?.hulls).toEqual({ ...INDEX.hulls, csc1_t3_2131: ['x', 'y'] });
    expect(index?.shapes).toEqual({ csc1_t3_2131: [1] });
    expect(INDEX.types[TENGU]).toEqual(['csc1_t3', 'caldaribase']);
  });

  it.each([
    ['fewer than four subsystems', TENGU, [1, 2, 3]],
    ['two for one slot and none for another', TENGU, [1, 5, 2, 3]],
    ['a body the build lacks', TENGU, [5, 2, 3, 4]],
    ['a subsystem the build does not know', TENGU, [1, 2, 3, 12]],
    ['another ship', 587, [1, 2, 3, 4]],
  ])("keeps the ship's own hull for %s", async (_, type, fitted) => {
    const body = await bodySource(skins)(ships, type, fitted);
    expect([body.name, body.ships, body.skins]).toEqual([null, ships, skins]);
  });

  it('keeps the own hull when the list does not load, and asks again the next time', async () => {
    const bodyOf = bodySource(skins);
    fetched.mockRejectedValueOnce(new Error('offline'));
    expect((await bodyOf(ships, TENGU, [1, 2, 3, 4])).name).toBeNull();
    expect((await bodyOf(ships, TENGU, [1, 2, 3, 4])).name).toBe('csc1_t3_2131');
  });

  it('asks for nothing more for a ship without bodies, or in data from before them', async () => {
    const bodyOf = bodySource(skins);
    await bodyOf(ships, 587, [1, 2, 3, 4]);
    const { bodies: _, ...older } = SHIPS;
    await bodyOf(readHologram(older, { baseUrl: BASE }), TENGU, [1, 2, 3, 4]);
    expect(fetched).not.toHaveBeenCalled();
  });
});

it("wears a SKIN in the body's own parts, maps and pattern place", async () => {
  const body = await bodySource(skins)(ships, TENGU, [1, 2, 3, 4]);
  const paints = paintSource(skins);
  const { signal } = new AbortController();
  const worn = await paints.paint(TENGU, 7, signal, body.skins);
  expect(worn).toMatchObject({ parts: ['p', 'q'], normals: { p: 'np' } });
  expect(worn?.pattern[0]?.rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const plain = await paints.paint(TENGU, 7, signal);
  expect(plain).toMatchObject({ parts: ['m'], normals: { m: 'nm' } });
});

it('makes no index without the main one or the look', () => {
  expect(withBody(null, LOOK, TENGU, 'csc1_t3_2131')).toBeNull();
  expect(withBody(INDEX, null, TENGU, 'csc1_t3_2131')).toBeNull();
});
