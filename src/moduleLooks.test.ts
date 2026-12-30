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
    'skins.json': { types: { 587: ['mf4_t1', 'minmatarbase'] }, hulls: {}, factions: {}, turretIndex: 'index' },
    'turrets/index.json': {
      types: {},
      models: [],
      modules: {
        kinds: { propulsion: [440], shieldBooster: [1], shieldHardener: [2], damageControl: [3, 4], cloak: [11578] },
        cycles: { 1: 4, 2: 10, 3: 10.8 },
        looks: { 3: 'damageControl', 4: 'vanguardControl', 11578: 'cloakCovert' },
        files: { tank: 'tank.1', damageControl: 'damageControl.1', cloakCovert: 'cloakCovert.1', cloakStarts: 'cloakStarts.1' },
      },
    },
    'modules/tank.1.json': {
      races: {
        minmatar: {
          shield: { constants: rows(10), maps: ['noise', 'beat'] },
        },
      },
      shapes: { mf4_t1: [0, 0, 0, 10, 11, 12, 13] },
      ships: { 587: ['mf4_t1', 'minmatar'] },
    },
    'modules/damageControl.1.json': {
      length: 10,
      layers: [{ constants: rows(10), maps: ['voronoi', 'beat'], curves: [] }],
    },
    'modules/cloakStarts.1.json': { mf4_t1: [0, 0, 0, 10] },
    'modules/cloakCovert.1.json': {
      length: 6,
      hidden: [[0, 0], [4.9, 1.13]],
      lit: [[0, 1], [6, 0]],
      bent: [[0, 0.1], [60, 0.1]],
      noise: 'noise',
      crossings: [{ color: [1, 1, 1, 1], noise: [1, 1, 0, 0], map: 'grad' }],
      shimmers: [{ color: [1, 1, 1, 1], noise: [1, 1, 0, 0], transform: [1, 1, 0, 0], scroll: [0, 0, 0, 0], map: 'grad' }],
      bend: { factors: [1, 1, 1, 1], cells: [80, 1, 0, 0], map: 'all' },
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
  it('reads a cloak with where it starts on this hull, and nothing for a hull it does not know', async () => {
    const load = moduleLoader(source, 587, new AbortController().signal);
    const [cloak] = await load([11578]);
    expect(cloak).toMatchObject({ kind: 'cloak', look: { kind: 'cloak', length: 6, starts: [0, 0, 0, 10] } });
    expect(asked().filter((file) => file.startsWith('effects/'))).toHaveLength(3);
    files['modules/cloakStarts.1.json'] = {};
    expect(await moduleLoader(source, 587, new AbortController().signal)([11578])).toEqual([]);
  });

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

  it('reads the beam of a remote module with its own maps', async () => {
    const index = files['turrets/index.json'] as { modules: Record<string, object> };
    Object.assign(index.modules.kinds!, { capacitor: [533] });
    Object.assign(index.modules.looks!, { 533: 'energyNeutralizer' });
    Object.assign(index.modules.files!, { energyNeutralizer: 'energyNeutralizer.1' });
    const zeros = (count: number) => Array.from({ length: count }, () => 0);
    const beam = {
      kind: 'beam',
      start: [0, 3],
      repeats: true,
      times: [0, 3],
      count: 1,
      draws: {
        meshes: [{ vertices: zeros(24), indices: [0, 1, 2] }],
        layers: [
          {
            mesh: 0,
            first: 0,
            count: 3,
            facing: 0,
            twoSided: 1,
            clamp: 0,
            maps: ['noise', 'beat', 'grad'],
            frame: zeros(12),
            color: [1, 1, 1],
            fresnel: [1, 1, 0],
            transforms: zeros(12),
            scrolls: zeros(12),
            place: [0, 1],
          },
        ],
        flares: [],
      },
      flares: [],
    };
    files['modules/energyNeutralizer.1.json'] = { ...beam, paced: true, bounds: 1.2 };
    const load = () => moduleLoader(source, 587, new AbortController().signal)([533]);
    const [module] = await load();
    expect(module).toMatchObject({ kind: 'capacitor', look: { kind: 'beam', paced: true, bounds: 1.2 } });
    expect(asked()).toContain('effects/grad.webp');
    files['modules/energyNeutralizer.1.json'] = beam;
    source = skinSource(BASE);
    expect(await load()).toEqual([]);
  });

  it('closes its maps with the ship', async () => {
    const ship = new AbortController();
    await moduleLoader(source, 587, ship.signal)([1]);
    ship.abort();
    await Promise.resolve();
    expect(close).toHaveBeenCalledTimes(2);
  });
});
