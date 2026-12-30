import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paint } from './paints.ts';
import { turretMaterials, type SkinColors, type SkinMaterial } from './skin.ts';

const colors = { glow: [1, 0, 0], materials: [] };
const index = {
  types: { '587': ['mf4_t1', 'minmatarbase'], '9': ['gone', 'minmatarbase'] },
  hulls: { mf4_t1: ['mf4.abc', null], gone: ['x.def'] },
  factions: { minmatarbase: colors },
};
const fetchMock = vi.fn();

function json(body: unknown, type = 'application/json') {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': type }),
    json: async () => body,
  };
}

const BASE = 'https://ships.example/v3/';

async function freshSkin() {
  vi.resetModules();
  const skin = await import('./skin.ts');
  const source = skin.skinSource(BASE);
  return {
    ...skin,
    loadIdlePose: (typeId: number) => skin.loadIdlePose(source, typeId),
    loadStances: (typeId: number, signal: AbortSignal) => skin.loadStances(source, typeId, signal),
    loadSkin: (
      typeId: number,
      partCount: number,
      signal: AbortSignal,
      paint: Paint | null = null,
      detail?: { siege: boolean; bends: boolean }
    ) => skin.loadSkin(source, typeId, partCount, signal, true, paint, detail),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close() {} }))
  );
});

const smartLayer = (maps: unknown[]) => ({
  mesh: 0,
  first: 0,
  count: 6,
  facing: 1,
  twoSided: 0,
  clamp: 0,
  maps,
  frame: [],
  color: [],
  fresnel: [],
  transforms: [],
  scrolls: [],
});

describe('loadIdlePose', () => {
  it('gives the parts and the lights of the hull from the index alone', async () => {
    const moves = { unit: 0.01, bones: [], vertices: [] };
    const spins = { bones: [[0, 0, 0, 0, 0, 1, 0.5]], vertices: [0, 3, 1, 2] };
    const posed = {
      ...index,
      moves: { mf4_t1: moves },
      spins: { mf4_t1: spins },
      lights: { mf4_t1: [[0, 0, 0, 1, 0, 0, 0]] },
    };
    fetchMock.mockImplementation(async () => json(posed));
    const { loadIdlePose } = await freshSkin();
    expect(await loadIdlePose(587)).toEqual({
      moves,
      spins,
      lights: posed.lights.mf4_t1,
      engines: [],
      cones: [],
    });
    expect(await loadIdlePose(9)).toEqual({
      moves: null,
      spins: null,
      lights: [],
      engines: [],
      cones: [],
    });
    expect(await loadIdlePose(1)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('loadStances', () => {
  it('fetches the stance file the index names for the hull, and nothing for a hull without one', async () => {
    const entry = { bones: [1] };
    fetchMock.mockImplementation(async (url: string) =>
      json(url.endsWith('skins.json') ? { ...index, stances: { mf4_t1: 'mf4_t1.ab' } } : entry)
    );
    const { loadStances } = await freshSkin();
    const signal = new AbortController().signal;
    expect(await loadStances(587, signal)).toEqual(entry);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/stances\/mf4_t1\.ab\.json$/),
      {
        signal,
      }
    );
    expect(await loadStances(9, signal)).toBeNull();
  });

  it('fetches the warp file from its own folder', async () => {
    const entry = { bones: [1] };
    fetchMock.mockImplementation(async (url: string) =>
      json(url.endsWith('skins.json') ? { ...index, warps: { mf4_t1: 'mf4_t1.cd' } } : entry)
    );
    const skin = await freshSkin();
    const source = skin.skinSource(BASE);
    const signal = new AbortController().signal;
    expect(await skin.loadClips(source, 587, signal, 'warps')).toEqual(entry);
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringMatching(/warps\/mf4_t1\.cd\.json$/), {
      signal,
    });
    expect(await skin.loadClips(source, 587, signal)).toBeNull();
  });
});

describe('loadSkin', () => {
  it('leaves the siege look unfetched when not wanted, and says so', async () => {
    const sieged = {
      ...index,
      fogInSiege: { mf4_t1: { minmatarbase: [] } },
      emittersOnSiege: { mf4_t1: { minmatarbase: {} } },
      effectsInSiege: { mf4_t1__minmatarbase: 'siege-1' },
    };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(sieged) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const lite = await loadSkin(587, 2, new AbortController().signal, null, {
      siege: false,
      bends: false,
    });
    expect(lite?.omitted).toEqual({ siege: true, bends: false });
    expect(lite?.siege).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url).join()).not.toContain('siege-1');
    expect((await loadSkin(587, 2, new AbortController().signal))?.omitted.siege).toBe(false);
  });

  it.each([
    ['lightWavesInSiege', { signals: ['t'], looks: { mf4_t1: { minmatarbase: { points: [] } } } }],
    ['lightInnersInSiege', { mf4_t1: { minmatarbase: { points: [1] } } }],
  ])('knows a siege look that only %s tells', async (key, table) => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json')
        ? json({ ...index, [key]: table })
        : { ok: true, blob: async () => new Blob() }
    );
    const skin = await freshSkin();
    expect(await skin.hasSiegeLook(skin.skinSource(BASE), 587)).toBe(true);
    const lite = { siege: false, bends: false };
    const signal = new AbortController().signal;
    expect((await skin.loadSkin(587, 2, signal, null, lite))?.omitted.siege).toBe(true);
  });

  it('closes the other maps of a finish set when one fails', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close }))
    );
    const finished = {
      ...index,
      hulls: { mf4_t1: [null, null] },
      finishes: { mf4_t1: { sets: [{ maps: ['good', 'bad'] }], runs: [] } },
    };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json')
        ? json(finished)
        : { ok: !url.includes('bad'), status: 404, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.finishes?.sets).toEqual([null]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('loads each set of a type once, and leaves a part without a set empty', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.colors).toEqual(colors);
    expect(skin?.sets[0]).not.toBeNull();
    expect(skin?.sets[1]).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/sets/mf4.abc.webp'
    );
  });

  it('gives the areas of the hull, and none for a hull that lists none', async () => {
    const withAreas = { ...index, areas: { mf4_t1: [[0, 2, 1, 1], []] } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withAreas) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.areaRuns).toEqual([
      [0, 2, 1, 1],
      [],
    ]);
    expect((await loadSkin(9, 1, new AbortController().signal))?.areaRuns).toBeNull();
  });

  it('reads the solid parts file the index names for the hull, or the worn skin, and has none without', async () => {
    const withParts = { ...index, opaqueParts: { mf4_t1: { minmatarbase: 'opaque-1111' } } };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withParts);
      if (url.endsWith('opaque-1111.json')) return json([]);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.opaques).toEqual([]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/turrets/opaque-1111.json'
    );
    fetchMock.mockClear();
    expect((await loadSkin(9, 1, new AbortController().signal))?.opaques).toEqual([]);
    expect(fetchMock.mock.calls.map(([url]) => url).join()).not.toContain('opaque-');
  });

  it('gives the turning parts of the hull, and none for a hull that lists none', async () => {
    const spins = { bones: [[0, 0, 0, 0, 0, 1, 0.5]], vertices: [0, 3, 1, 2] };
    const withSpins = { ...index, spins: { mf4_t1: spins } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withSpins) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.spins).toEqual(spins);
    expect((await loadSkin(9, 1, new AbortController().signal))?.spins).toBeNull();
  });

  it('gives the keyed parts of the hull, and none for a hull that lists none', async () => {
    const moves = {
      unit: 0.01,
      bones: [[0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0]],
      vertices: [0, 5],
    };
    const withMoves = { ...index, moves: { mf4_t1: moves } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withMoves) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.moves).toEqual(moves);
    expect((await loadSkin(9, 1, new AbortController().signal))?.moves).toBeNull();
  });

  it("loads a part's own normal map beside its set, and goes without it when it fails", async () => {
    const withNormals = { ...index, normals: { 'mf4.abc': 'mf4.abc.n' } };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withNormals);
      if (url.endsWith('mf4.abc.n.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.sets[0]).not.toBeNull();
    expect(skin?.normals).toEqual([null, null]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/sets/mf4.abc.n.webp'
    );
  });

  it("loads a part's surface map beside its set, and goes without it when it fails", async () => {
    const withSurfaces = { ...index, surfaces: { 'mf4.abc': 'mf4.abc.s' } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withSurfaces) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.surfaces[0]).not.toBeNull();
    expect(skin?.surfaces[1]).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/sets/mf4.abc.s.webp'
    );
  });

  it("takes the sets a faction has of its own for a hull before the hull's plain ones", async () => {
    const own = { ...index, hulls: { ...index.hulls, mf4_t1__minmatarbase: ['own.abc', null] } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(own) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    await loadSkin(587, 2, new AbortController().signal);
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).toContain('https://ships.example/v3/sets/own.abc.webp');
    expect(urls).not.toContain('https://ships.example/v3/sets/mf4.abc.webp');
  });

  it('gives a hull its spotlight cones and has none for a hull without', async () => {
    const cones = [[0.1, 0.2, 1, 0.2, 0.05, 0.2, 0]];
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json')
        ? json({ ...index, cones: { mf4_t1: cones } })
        : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.cones).toEqual(cones);
    expect((await loadSkin(9, 1, new AbortController().signal))?.cones).toEqual([]);
  });

  it("loads a hull's decal atlas with its boxes, and goes without it when it fails", async () => {
    const items = [{ rows: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], axis: [1, 0, 0] }];
    const withDecals = {
      ...index,
      decals: { mf4_t1__minmatarbase: { file: 'mf4_t1__minmatarbase.abc', items } },
    };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withDecals) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.decals?.items).toEqual(items);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/decals/mf4_t1__minmatarbase.abc.webp'
    );

    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withDecals);
      if (url.includes('/decals/')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const failed = await (await freshSkin()).loadSkin(587, 2, new AbortController().signal);
    expect(failed?.sets[0]).not.toBeNull();
    expect(failed?.decals).toBeNull();
  });

  it('loads the decal surface atlas and repeats only when they match the decals', async () => {
    const items = [{ rows: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], axis: [1, 0, 0] }];
    const build = (repeats: number[]) => ({
      ...index,
      decals: { mf4_t1__minmatarbase: { file: 'mf4_t1__minmatarbase.abc', items } },
      decalSurfaces: { mf4_t1__minmatarbase: { file: 'mf4_t1__minmatarbase.abc.s', repeats } },
    });
    let skins = build([6]);
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(skins) : { ok: true, blob: async () => new Blob() }
    );
    const skin = await (await freshSkin()).loadSkin(587, 2, new AbortController().signal);
    expect(skin?.decals?.surface).not.toBeNull();
    expect(skin?.decals?.repeats).toEqual([6]);

    skins = build([6, 0]);
    const off = await (await freshSkin()).loadSkin(587, 2, new AbortController().signal);
    expect(off?.decals?.items).toEqual(items);
    expect(off?.decals?.surface).toBeNull();
    expect(off?.decals?.repeats).toEqual([]);
  });

  it("loads a hull's recess shading with the vertices it was made for, and goes without it when it fails or is misshapen", async () => {
    const shaded = { mf4_t1: { file: 'mf4_t1.aa', vertices: 120 }, gone: { file: 7 } };
    const withOcclusion = { ...index, occlusion: shaded };
    let failing = false;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withOcclusion);
      if (failing && url.includes('/occlusion/')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.occlusion?.vertices).toBe(120);
    expect(skin?.occlusion?.map).toBeDefined();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://ships.example/v3/occlusion/mf4_t1.aa.webp'
    );
    expect((await loadSkin(9, 1, new AbortController().signal))?.occlusion).toBeNull();
    failing = true;
    const without = await loadSkin(587, 2, new AbortController().signal);
    expect(without?.sets[0]).not.toBeNull();
    expect(without?.occlusion).toBeNull();
  });

  it('draws recess shading only when it was made for the hull and the device can hold it', async () => {
    const { recessShading } = await freshSkin();
    const map = { width: 256, height: 40 } as ImageBitmap;
    const occlusion = { map, vertices: 10000 };
    expect(recessShading(occlusion, 10000, 4096)).toBe(map);
    expect(recessShading(occlusion, 9999, 4096)).toBeNull();
    expect(recessShading(occlusion, 10000, 32)).toBeNull();
    expect(recessShading({ map, vertices: 20000 }, 20000, 4096)).toBeNull();
    expect(recessShading(null, 10000, 4096)).toBeNull();
  });

  it('has no recess shading for skins built before it', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.occlusion).toBeNull();
  });

  it("loads a hull's plane sets with each texture once, tinted for the faction", async () => {
    const field = {
      maps: ['caustics.aa', 'caustics.aa', 'soft.bb'],
      haze: 0,
      atlas: 1,
      items: [[1]],
    };
    const haze = { maps: ['dirt.cc', 'white.dd', 'spot.ee'], haze: 1, atlas: 1, items: [[2]] };
    const tints = [[0.25, 0.4, 0.35]];
    const withPlanes = {
      ...index,
      planes: { mf4_t1: [field, haze], gone: [field] },
      planeTints: { mf4_t1__minmatarbase: tints },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withPlanes);
      if (url.endsWith('spot.ee.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const closed = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: closed }))
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.planeTints).toEqual(tints);
    expect(skin?.planes).toHaveLength(1);
    expect(skin?.planes[0]).toMatchObject({ haze: 0, atlas: 1, items: [[1]] });
    expect(skin?.planes[0]?.maps).toHaveLength(3);
    expect(skin?.planes[0]?.maps[0]).toBe(skin?.planes[0]?.maps[1]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/planes/caustics.aa.webp'))).toHaveLength(1);
    expect(closed).toHaveBeenCalledTimes(2);

    const untinted = await loadSkin(9, 1, new AbortController().signal);
    expect(untinted?.planes).toEqual([]);
    expect(untinted?.planeTints).toEqual([]);
  });

  it("loads a hull's glow decals from the plane textures, sharing one with a plane set, coloured for the faction", async () => {
    const field = { maps: ['white.dd', 'white.dd', 'soft.bb'], haze: 0, atlas: 1, items: [[1]] };
    const rings = { maps: ['dashes.aa', 'pulse.bb'], items: [[1], [2]] };
    const bar = { maps: ['bar.cc', 'white.dd'], items: [[3]] };
    const lost = { maps: ['bar.cc', 'gone.ee'], items: [[4]] };
    const tints = [[0.1, 0.2, 0.3]];
    const withGlows = {
      ...index,
      planes: { mf4_t1: [field] },
      planeTints: { mf4_t1__minmatarbase: [[1, 1, 1]] },
      glows: { mf4_t1: [rings, bar, lost], gone: [rings] },
      glowTints: { mf4_t1__minmatarbase: tints },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withGlows);
      if (url.endsWith('gone.ee.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinBitmaps } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.glowTints).toEqual(tints);
    expect(skin?.glows.map((set) => set.items)).toEqual([[[1], [2]], [[3]]]);
    expect(skin?.glows[1]?.maps[1]).toBe(skin?.planes[0]?.maps[0]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/planes/white.dd.webp'))).toHaveLength(1);
    expect(urls).toContain('https://ships.example/v3/planes/dashes.aa.webp');
    expect(skinBitmaps(skin!)).toEqual(expect.arrayContaining(skin!.glows[0]!.maps));

    const uncoloured = await loadSkin(9, 1, new AbortController().signal);
    expect(uncoloured?.glows).toEqual([]);
    expect(uncoloured?.glowTints).toEqual([]);
  });

  it('has no glow decals for skins built before them', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.glows).toEqual([]);
    expect(skin?.glowTints).toEqual([]);
  });

  it('has no planes for skins built before plane sets', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.planes).toEqual([]);
  });

  it('loads the effects of the groups the faction shows, each texture once', async () => {
    const layer = (maps: string[]) => ({ mesh: 0, maps });
    const shown = {
      group: 'fx',
      meshes: [],
      flares: [[1]],
      layers: [layer(['a.11', 'a.11', 'm.22']), layer(['a.11', 'gone.33'])],
    };
    const withEffects = {
      ...index,
      effectSets: { mf4_t1__minmatarbase: 'mf4_t1.77', gone__minmatarbase: 'gone.88' },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withEffects);
      if (url.endsWith('/effects/mf4_t1.77.json')) return json([shown]);
      if (url.endsWith('gone.33.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinBitmaps } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.effects).toHaveLength(1);
    expect(skin?.effects[0]).toMatchObject({ group: 'fx', flares: [[1]] });
    expect(skin?.effects[0]?.layers).toHaveLength(1);
    const maps = skin?.effects[0]?.layers[0]?.maps ?? [];
    expect(maps).toHaveLength(3);
    expect(maps[0]).toBe(maps[1]);
    expect(skinBitmaps(skin!)).toContain(maps[2]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/effects/a.11.webp'))).toHaveLength(1);
    expect(urls.some((url) => url.includes('gone.88'))).toBe(false);
  });

  it('adds the smart lights of the hull in the faction, after its effects', async () => {
    const lights = { meshes: [], flares: [[2]], layers: [smartLayer(['s.55'])] };
    const withLights = {
      ...index,
      effectSets: { mf4_t1__minmatarbase: 'mf4_t1.77' },
      smartLights: {
        mf4_t1: { minmatarbase: lights, other: lights },
        gone: { minmatarbase: lights },
      },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withLights);
      if (url.endsWith('.json'))
        return json([{ group: 'fx', meshes: [], flares: [[1]], layers: [] }]);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinBitmaps, skinEffects } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.effects.map((set) => set.flares)).toEqual([[[1]]]);
    expect(skin?.smartLights?.flares).toEqual([[2]]);
    expect(skin?.smartLights?.layers).toHaveLength(1);
    expect(skinEffects(skin!).map((set) => set.flares)).toEqual([[[1]], [[2]]]);
    expect(skinBitmaps(skin!)).toContain(skin?.smartLights?.layers[0]?.maps[0]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/effects/s.55.webp'))).toHaveLength(1);
  });

  it("reads the riders of the SKIN's look, the type's own when the look names none", async () => {
    const served = { ...index, riderSets: { mf4_t1__minmatarbase: 'riders-mf4_t1.11' } };
    const riders: Record<string, unknown> = {
      'riders-mf4_t1.11': { meshes: [], flares: [[1]], layers: [] },
      'riders-mf4_t1.22': { meshes: [], flares: [[2]], layers: [] },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(served);
      const name = url.match(/effects\/(.+)\.json$/)?.[1];
      if (name) return json(riders[name]);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const flaresIn = async (look: Record<string, unknown> | null) => {
      const paint = {
        parts: null,
        colors: null,
        materials: null,
        pattern: [],
        normals: {},
        surfaces: {},
        look,
      };
      const skin = await loadSkin(587, 2, new AbortController().signal, paint);
      return skin?.effects.map((set) => set.flares);
    };
    expect(await flaresIn({ riderSets: 'riders-mf4_t1.22' })).toEqual([[[2]]]);
    expect(await flaresIn({ riderSets: null })).toEqual([]);
    expect(await flaresIn({})).toEqual([[[1]]]);
    expect(await flaresIn(null)).toEqual([[[1]]]);
  });

  it("shows the lamps and planes of the SKIN's look, the hull's own where the look has none", async () => {
    const lamp = (x: number) => [x, 0, 0, 1, 0, 0, 0];
    const plane = (map: string) => ({ maps: [map], haze: 0, atlas: 1, items: [[0]] });
    const served = {
      ...index,
      lights: { mf4_t1: [lamp(1)] },
      moves: { mf4_t1: { unit: 1, bones: [], vertices: [], lights: [1, 1] } },
      planes: { mf4_t1: [plane('own')] },
      planeTints: { mf4_t1__minmatarbase: [[1, 1, 1]] },
    };
    const look = {
      lamps: { rows: [lamp(2), lamp(3)], parts: [0, 1, 2, 1] },
      planes: { sets: [plane('worn'), plane('more')], tints: [[0, 1, 0]] },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(served);
      if (url.endsWith('effects/look-mf4_t1.1.json')) return json(look);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const shown = async (worn: Record<string, unknown> | null) => {
      const paint = {
        parts: null,
        colors: null,
        materials: null,
        pattern: [],
        normals: {},
        surfaces: {},
        look: worn,
      };
      const skin = await loadSkin(587, 2, new AbortController().signal, paint);
      return [
        skin?.lights.map(([x]) => x),
        skin?.moves?.lights,
        skin?.planes.length,
        skin?.planeTints,
      ];
    };
    expect(await shown({ lookLights: 'look-mf4_t1.1' })).toEqual([
      [2, 3],
      [0, 1, 2, 1],
      2,
      [[0, 1, 0]],
    ]);
    expect(await shown({})).toEqual([[1], [1, 1], 1, [[1, 1, 1]]]);
    expect(await shown({ lookLights: 'look-mf4_t1.gone' })).toEqual([[1], [1, 1], 1, [[1, 1, 1]]]);
  });

  it('takes every light of a hull from its own file, and the short lists when it is gone', async () => {
    const served = {
      ...index,
      pointLights: { mf4_t1: { minmatarbase: 'short' } },
      spotLightsInSiege: { mf4_t1: { minmatarbase: 'short in siege' } },
      lightInners: { mf4_t1: { minmatarbase: { points: [1] } } },
      lightWaves: { signals: ['t'], looks: { mf4_t1: { minmatarbase: { points: 'short waves' } } } },
      riderSets: { mf4_t1__minmatarbase: 'riders-mf4_t1.1' },
    };
    const files: Record<string, unknown> = {
      'lights-mf4_t1.1': {
        pointLights: 'every',
        spotLights: 'spots',
        spotCones: 'profiles',
        lightInners: { points: [2] },
        lightWaves: 'waves',
        siege: {
          lightWaves: 'waves in siege',
          pointLights: 'every in siege',
          spotLights: 'spots in siege',
          spotCones: 'profiles in siege',
        },
      },
      'riders-mf4_t1.1': {
        meshes: [],
        flares: [],
        layers: [],
        lamps: 'few',
        moreLamps: 'all',
        moreLampInners: 'cores',
        lampCones: 'few profiles',
        moreLampCones: 'all profiles',
      },
    };
    const lit = async (file: string, siege = true) => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.endsWith('skins.json'))
          return json({ ...served, moreLights: { mf4_t1__minmatarbase: file } });
        const name = url.match(/effects\/(.+)\.json$/)?.[1];
        if (name) return name in files ? json(files[name]) : { ok: false, status: 404 };
        return { ok: true, blob: async () => new Blob() };
      });
      const { loadSkin } = await freshSkin();
      return loadSkin(587, 2, new AbortController().signal, null, { siege, bends: true });
    };
    expect(await lit('lights-mf4_t1.1')).toMatchObject({
      pointLights: 'every',
      spotLights: 'spots',
      spotCones: 'profiles',
      lightInners: { points: [2] },
      lightWaves: 'waves',
      riderLamps: 'all',
      riderLampInners: 'cores',
      riderLampCones: 'all profiles',
      siege: {
        pointLights: 'every in siege',
        spotLights: 'spots in siege',
        spotCones: 'profiles in siege',
        lightWaves: 'waves in siege',
      },
    });
    const compact = await lit('lights-mf4_t1.1', false);
    expect(compact?.siege).toBeNull();
    expect(compact?.omitted.siege).toBe(true);
    expect(await lit('lights-mf4_t1.gone')).toMatchObject({
      pointLights: 'short',
      spotLights: undefined,
      lightInners: { points: [1] },
      lightWaves: { signals: ['t'], points: 'short waves' },
      siege: {
        spotLights: 'short in siege',
        lightWaves: { signals: ['t'], points: 'short waves' },
      },
    });
  });

  it('fades the smart lights at rest out and their warp sets in, the more sets included', async () => {
    const lights = { meshes: [], flares: [[2]], layers: [] };
    const served = {
      ...index,
      effectSets: { mf4_t1__minmatarbase: 'mf4_t1.77' },
      moreEffects: { mf4_t1__minmatarbase: 'more-mf4_t1.88' },
      smartLights: { mf4_t1: { minmatarbase: lights } },
      smartLightsInWarp: { mf4_t1__minmatarbase: 'warp-mf4_t1.99' },
    };
    const sets: Record<string, unknown> = {
      'mf4_t1.77': [{ group: 'fx', meshes: [], flares: [[1]], layers: [] }],
      'more-mf4_t1.88': [{ group: 'smart', meshes: [], flares: [[3]], layers: [] }],
      'warp-mf4_t1.99': [{ group: 'smart', meshes: [], flares: [[4]], layers: [] }],
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(served);
      const name = url.match(/effects\/(.+)\.json$/)?.[1];
      if (name) return json(sets[name]);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinEffects } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skinEffects(skin!).map((set) => [set.flares[0]![0], set.warp ?? 0])).toEqual([
      [1, 0],
      [3, 1],
      [2, 1],
      [4, 2],
    ]);
  });

  it('tags the sets the ship in flight changes: stopped, at speed, in warp', async () => {
    const served = {
      ...index,
      effectSets: { mf4_t1__minmatarbase: 'mf4_t1.77' },
      effectsInWarp: { mf4_t1__minmatarbase: 'speed-mf4_t1.11' },
    };
    const set = (group: string, x: number) => ({ group, meshes: [], flares: [[x]], layers: [] });
    const sets: Record<string, unknown> = {
      'mf4_t1.77': [set('fx', 1)],
      'speed-mf4_t1.11': { step: 1, into: [0, 1], fast: [set('fx', 2)], warp: [set('fx', 3)] },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(served);
      const name = url.match(/effects\/(.+)\.json$/)?.[1];
      if (name) return json(sets[name]);
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinEffects } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.speed).toMatchObject({ step: 1, into: [0, 1] });
    expect(skinEffects(skin!).map((drawn) => [drawn.flares[0]![0], drawn.warp])).toEqual([
      [1, 5],
      [2, 6],
      [3, 7],
    ]);
  });

  it('ignores smart lights that are not an effect set, and fetches nothing for them', async () => {
    const good = { meshes: [], flares: [[2]], layers: [smartLayer(['s.55'])] };
    for (const lights of [
      { ...good, flares: 'none' },
      { ...good, flares: [2] },
      { ...good, layers: [{ mesh: 0, maps: ['s.55'] }] },
      { ...good, layers: [{ ...smartLayer(['s.55']), maps: [5] }] },
      { ...good, meshes: [{ vertices: [0] }] },
      [good],
      'lights',
    ]) {
      fetchMock.mockClear();
      fetchMock.mockImplementation(async (url: string) =>
        url.endsWith('skins.json')
          ? json({ ...index, smartLights: { mf4_t1: { minmatarbase: lights } } })
          : { ok: true, blob: async () => new Blob() }
      );
      const { loadSkin, skinEffects } = await freshSkin();
      const skin = await loadSkin(587, 2, new AbortController().signal);
      expect(skin?.smartLights).toBeNull();
      expect(skinEffects(skin!)).toEqual([]);
      expect(fetchMock.mock.calls.some(([url]) => (url as string).includes('s.55'))).toBe(false);
    }
  });

  it('has no effects for skins built before them, or a faction that shows none', async () => {
    const unshown = { ...index, effectSets: { mf4_t1__other: 'mf4_t1.77' } };
    const missing = { ...index, effectSets: { mf4_t1__minmatarbase: 'mf4_t1.77' } };
    for (const served of [index, unshown, missing]) {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.endsWith('skins.json')) return json(served);
        if (url.endsWith('.json')) return { ok: false, status: 404 };
        return { ok: true, blob: async () => new Blob() };
      });
      const { loadSkin } = await freshSkin();
      expect((await loadSkin(587, 2, new AbortController().signal))?.effects).toEqual([]);
    }
  });

  it('is null for a type with no skin, or a hull whose parts do not match', async () => {
    fetchMock.mockResolvedValue(json(index));
    const { loadSkin } = await freshSkin();
    const signal = new AbortController().signal;
    expect(await loadSkin(1, 2, signal)).toBeNull();
    expect(await loadSkin(587, 3, signal)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is null where no skins are hosted, even when the page falls back to HTML', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, headers: new Headers() });
    const missing = await freshSkin();
    expect(await missing.loadSkin(587, 2, new AbortController().signal)).toBeNull();

    fetchMock.mockResolvedValueOnce(json('<html>', 'text/html'));
    const fallback = await freshSkin();
    expect(await fallback.loadSkin(587, 2, new AbortController().signal)).toBeNull();
  });

  it('asks again after the index failed to load', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers() })
      .mockResolvedValue(json(index));
    const { loadSkin } = await freshSkin();
    const signal = new AbortController().signal;
    await expect(loadSkin(1, 2, signal)).rejects.toThrow('skins.json: 503');
    expect(await loadSkin(1, 2, signal)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('turretMaterials', () => {
  const material = (gloss: number): SkinMaterial => ({
    diffuse: [gloss, 0, 0],
    fresnel: [0, 0, 0],
    dust: [0, 0, 0],
    gloss,
  });
  const colors: SkinColors = {
    materials: [material(1), material(2), material(3), material(4)],
    glow: [0, 0, 0],
  };
  const glosses = (found: SkinColors['materials']) => found.map(({ gloss }) => gloss);

  it("gives each turret slot the hull's primary material the faction names for it", () => {
    expect(glosses(turretMaterials({ ...colors, turretUsage: [1, 0, 2, 2] }))).toEqual([2, 1, 3, 3]);
  });

  it("keeps the hull's own order without a usage, or with one that is not four slots", () => {
    expect(turretMaterials(colors)).toBe(colors.materials);
    expect(turretMaterials({ ...colors, turretUsage: [1, 0] })).toBe(colors.materials);
    expect(turretMaterials({ ...colors, turretUsage: [1, 0, 2, 4] })).toBe(colors.materials);
  });
});
