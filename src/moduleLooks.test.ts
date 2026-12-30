import { beforeEach, describe, expect, it, vi } from 'vitest';
import { moduleLoader } from './moduleLooks.ts';
import { skinSource } from './skin.ts';

const BASE = 'https://ships.example/';
const rows = (count: number) => Array.from({ length: count }, () => [1, 0, 0, 0]);
const fetchMock = vi.fn();
const close = vi.fn();
let files: Record<string, unknown>;
let source: ReturnType<typeof skinSource>;

beforeEach(() => {
  files = {
    'skins.json': { types: {}, hulls: {}, factions: {}, turretIndex: 'index' },
    'turrets/index.json': {
      types: {},
      models: [],
      modules: {
        kinds: { propulsion: [440], shieldBooster: [1], shieldHardener: [2], damageControl: [3, 4] },
        cycles: { 1: 4, 2: 10, 3: 10.8 },
        looks: { 3: 'damageControl', 4: 'vanguardControl' },
        files: { tank: 'tank.1', damageControl: 'damageControl.1' },
      },
    },
    'modules/tank.1.json': {
      races: {
        minmatar: {
          shield: { constants: rows(10), maps: ['noise', 'beat'] },
          armor: { constants: rows(4), maps: ['all', 'grad'] },
        },
      },
      shapes: { mf4_t1: [0, 0, 0, 10, 11, 12, 13] },
      ships: { 587: ['mf4_t1', 'minmatar'] },
    },
    'modules/damageControl.1.json': {
      length: 10,
      layers: [{ constants: rows(10), maps: ['voronoi', 'beat'], curves: [] }],
    },
    ...Object.fromEntries(
      ['noise', 'beat', 'all', 'grad', 'voronoi'].map((name) => [`effects/${name}.webp`, name])
    ),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    const file = files[url.slice(BASE.length)];
    if (file === undefined) return new Response(null, { status: 404 });
    return typeof file === 'string' ? new Response(file) : Response.json(file);
  });
  vi.stubGlobal('fetch', fetchMock);
  close.mockReset();
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({ name: await blob.text(), close }));
  source = skinSource(BASE);
});

const asked = () =>
  fetchMock.mock.calls
    .map(([url]) => (url as string).slice(BASE.length))
    .filter((file) => !/^(skins|turrets)/.test(file));

describe('moduleLoader', () => {
  it('loads only what the running modules show, once', async () => {
    const load = moduleLoader(source, 587, new AbortController().signal);
    expect(await load([])).toEqual([]);
    expect(asked()).toEqual([]);
    const [booster, hardener] = await load([1, 2, 1]);
    expect(booster).toMatchObject({ id: 1, kind: 'shieldBooster', cycle: 4 });
    expect(booster!.look).toMatchObject({ kind: 'shield', shape: [0, 0, 0, 10, 11, 12, 13] });
    expect(hardener!.look).toBe(booster!.look);
    expect(asked()).toEqual(['modules/tank.1.json', 'effects/noise.webp', 'effects/beat.webp']);
    const [control] = await load([3]);
    expect(control!.look).toMatchObject({ kind: 'overlay', length: 10 });
    expect(asked().slice(3)).toEqual(['modules/damageControl.1.json', 'effects/voronoi.webp']);
  });

  it('runs propulsion without a file, and leaves out what it cannot draw', async () => {
    const load = moduleLoader(source, 587, new AbortController().signal);
    expect(await load([440, 4, 999])).toEqual([
      { id: 440, kind: 'propulsion', cycle: 0, look: null },
    ]);
    const other = moduleLoader(source, 1, new AbortController().signal);
    expect(await other([1])).toEqual([]);
  });

  it('leaves out a look whose file is not what it should be, and tries a failed one again', async () => {
    files['modules/damageControl.1.json'] = { length: 10, layers: [{ constants: rows(2) }] };
    const load = moduleLoader(source, 587, new AbortController().signal);
    expect(await load([3])).toEqual([]);
    delete files['effects/noise.webp'];
    expect(await load([1])).toEqual([]);
    files['effects/noise.webp'] = 'noise';
    expect(await load([1])).toHaveLength(1);
  });

  it('closes its maps with the ship', async () => {
    const ship = new AbortController();
    await moduleLoader(source, 587, ship.signal)([1]);
    ship.abort();
    await Promise.resolve();
    expect(close).toHaveBeenCalledTimes(2);
  });
});
