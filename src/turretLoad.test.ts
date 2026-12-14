import { beforeEach, describe, expect, it, vi } from 'vitest';
import { skinSource } from './skin.ts';
import { loadOpaques, turretLoader } from './turretLoad.ts';

const BASE = 'https://ships.example/';
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const OLD_SKINS = { types: { 587: ['mf4_t1', 'minmatarbase'] }, hulls: {}, factions: {} };
const SKINS = { ...OLD_SKINS, turrets: { mf4_t1: 'mf4_t1.aaaa' }, turretIndex: 'index.bbbb' };
const INDEX = {
  types: { 486: 0 },
  models: [
    {
      mesh: 'auto-1.cccc',
      set: 'auto-2.dddd',
      surface: 'auto-2.eeee.s',
      clip: -0.5,
      locator: 'locator_turret_',
    },
  ],
};
const MOUNTS = {
  locator_turret_: [
    [1, 0, ...IDENTITY],
    [2, 0, ...IDENTITY],
    [2, 3, ...IDENTITY],
  ],
};
const HULL_PACKER: string = '../pipeline/lib/hologramHull.mjs';
const { packHull } = (await import(HULL_PACKER)) as {
  packHull: (mesh: unknown) => { bytes: Uint8Array<ArrayBuffer> };
};
const MESH = packHull({
  centre: [0, 0, 0],
  size: 1,
  vertices: [
    { position: [0, 0, 0], normal: [0, 1, 0], uv: [0, 0] },
    { position: [1, 0, 0], normal: [0, 1, 0], uv: [1, 0] },
    { position: [0, 0, 1], normal: [0, 1, 0], uv: [0, 1] },
  ],
  parts: new Map([['n', [[0, 1, 2]]]]),
}).bytes;

const fetchMock = vi.fn();
const close = vi.fn();
let files: Record<string, unknown>;

beforeEach(() => {
  fetchMock.mockReset();
  close.mockReset();
  files = {
    'skins.json': SKINS,
    'turrets/index.bbbb.json': INDEX,
    'turrets/mf4_t1.aaaa.json': MOUNTS,
    'turrets/auto-1.cccc.hull': MESH,
    'sets/auto-2.dddd.webp': 'albedo',
    'sets/auto-2.eeee.s.webp': 'surface',
  };
  fetchMock.mockImplementation(async (url: string) => {
    const file = files[url.slice(BASE.length)];
    if (file === undefined) return new Response(null, { status: 404 });
    if (file instanceof Uint8Array) return new Response(file as Uint8Array<ArrayBuffer>);
    if (typeof file === 'string') return new Response(file);
    return new Response(JSON.stringify(file), {
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({ name: await blob.text(), close }));
});

const signal = new AbortController().signal;
const fetched = () => fetchMock.mock.calls.map(([url]) => String(url).slice(BASE.length));

describe('turretLoader', () => {
  it('draws nothing and asks for nothing for a fit with no high slot modules', async () => {
    const load = turretLoader(skinSource(BASE), 587, signal);
    expect(await load([null, null])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('draws nothing, without an error, from a build that has no turrets', async () => {
    files['skins.json'] = OLD_SKINS;
    const load = turretLoader(skinSource(BASE), 587, signal);
    expect(await load([486])).toEqual([]);
    expect(fetched()).toEqual(['skins.json']);
  });

  it("places a module on its slot's mounts, with its model, maps and base clip", async () => {
    const load = turretLoader(skinSource(BASE), 587, signal);
    const [placed, ...more] = await load([null, 486, 486]);
    expect(more).toEqual([]);
    expect(placed?.model).toBe(0);
    expect(placed?.mounts.count).toBe(3);
    expect(placed?.turret.clip).toBe(-0.5);
    expect(placed?.turret.mesh.indices).toHaveLength(3);
    expect(
      placed?.turret.maps.map((map) => (map as { name?: string } | null)?.name ?? null)
    ).toEqual(['albedo', 'surface', null]);
  });

  it('reads the index, the mounts and each model once across fits', async () => {
    const source = skinSource(BASE);
    const load = turretLoader(source, 587, signal);
    await load([486]);
    await load([486, 486]);
    await turretLoader(source, 587, signal)([null]);
    expect(fetched().filter((file) => file.startsWith('turrets/'))).toEqual([
      'turrets/index.bbbb.json',
      'turrets/mf4_t1.aaaa.json',
      'turrets/auto-1.cccc.hull',
    ]);
  });

  it("reads a model's poses when the build names them, and draws it at bind pose without", async () => {
    const pose = { moves: { unit: 1, bones: [], vertices: [] } };
    const load = turretLoader(skinSource(BASE), 587, signal);
    expect((await load([486]))[0]?.turret.pose).toBeNull();
    files['turrets/index.bbbb.json'] = {
      ...INDEX,
      models: [{ ...INDEX.models[0], pose: 'auto-1-pose.ffff' }],
    };
    files['turrets/auto-1-pose.ffff.json'] = pose;
    const source = skinSource(BASE);
    expect((await turretLoader(source, 587, signal)([486]))[0]?.turret.pose).toEqual(pose);
    delete files['turrets/auto-1-pose.ffff.json'];
    expect((await turretLoader(skinSource(BASE), 587, signal)([486]))[0]?.turret.pose).toBeNull();
  });

  describe('a strategic cruiser', () => {
    const at = (x: number) => [...IDENTITY.slice(0, 12), x, 0, 0, 1];
    const T3_SKINS = {
      ...SKINS,
      types: { ...SKINS.types, 29984: ['csc1_t3', 'caldaribase'] },
      turrets: { ...SKINS.turrets, csc1_t3: 'csc1_t3.aaaa' },
      subsystems: {
        types: { 45627: 'csc1_t3_s1v1', 45601: 'csc1_t3_s3v1' },
        hulls: { csc1_t3_s1v1: 'core.1111', csc1_t3_s3v1: 'off.2222' },
      },
    };
    beforeEach(() => {
      files['skins.json'] = T3_SKINS;
      files['turrets/csc1_t3.aaaa.json'] = { locator_turret_: [[1, 0, ...at(0).map(() => 0)]] };
      files['turrets/core.1111.json'] = {
        next: [0, 10, 0],
        mounts: { locator_turret_: [[2, 0, ...at(5)]] },
      };
      files['turrets/off.2222.json'] = {
        next: null,
        mounts: { locator_turret_: [[1, 0, ...at(7)]] },
      };
    });

    it("places a slot on the fitted subsystems' mounts, shifted by the ones before", async () => {
      const load = turretLoader(skinSource(BASE), 29984, signal);
      const [placed] = await load([486, 486], [45601, 45627]);
      expect(placed?.mounts.count).toBe(2);
      expect([...placed!.mounts.data.slice(12, 15)]).toEqual([7, 10, 0]);
      expect([...placed!.mounts.data.slice(26 + 12, 26 + 15)]).toEqual([5, 0, 0]);
    });

    it('draws nothing, not the hull zero-size mounts, with no subsystem fitted', async () => {
      const load = turretLoader(skinSource(BASE), 29984, signal);
      expect(await load([486, 486])).toEqual([]);
      expect(await load([486, 486], [999])).toEqual([]);
    });

    it('leaves a subsystem whose mounts cannot be fetched out', async () => {
      delete files['turrets/core.1111.json'];
      const load = turretLoader(skinSource(BASE), 29984, signal);
      const [placed] = await load([486, 486], [45627, 45601]);
      expect(placed?.mounts.count).toBe(1);
    });

    it('leaves a hull of a build with no subsystems on its own mounts', async () => {
      files['skins.json'] = { ...SKINS, types: { 587: ['mf4_t1', 'minmatarbase'] } };
      const load = turretLoader(skinSource(BASE), 587, signal);
      expect((await load([486, 486], [45601]))[0]?.mounts.count).toBe(3);
    });
  });

  it('leaves out a model whose files cannot be fetched', async () => {
    delete files['sets/auto-2.dddd.webp'];
    const load = turretLoader(skinSource(BASE), 587, signal);
    expect(await load([486])).toEqual([]);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('loadOpaques', () => {
  const SOLID = [
    {
      mesh: 'auto-1.cccc',
      set: 'auto-2.dddd',
      normal: 'auto-2.nnnn.n',
      mounts: [[0, 2, ...IDENTITY]],
    },
  ];
  beforeEach(() => {
    files['turrets/opaque-1111.json'] = SOLID;
    files['sets/auto-2.nnnn.n.webp'] = 'normal';
  });

  it('places a hull solid parts on their mount, riding the part the file names', async () => {
    const placed = await loadOpaques(BASE, 'opaque-1111', signal);
    expect(placed).toHaveLength(1);
    expect(placed[0]?.mounts.count).toBe(1);
    expect(placed[0]?.mounts.data[25]).toBe(2);
    expect(fetched()).toEqual([
      'turrets/opaque-1111.json',
      'turrets/auto-1.cccc.hull',
      'sets/auto-2.dddd.webp',
      'sets/auto-2.nnnn.n.webp',
    ]);
  });

  it('draws nothing, without a request or an error, for a hull with none', async () => {
    expect(await loadOpaques(BASE, undefined, signal)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await loadOpaques(BASE, 'missing', signal)).toEqual([]);
  });

  it('skips a part that is malformed or whose files are missing', async () => {
    files['turrets/opaque-1111.json'] = [{ mesh: 'x' }, { ...SOLID[0], mesh: 'gone' }, 7];
    expect(await loadOpaques(BASE, 'opaque-1111', signal)).toEqual([]);
  });
});
