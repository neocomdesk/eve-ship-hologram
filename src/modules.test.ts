import { beforeEach, describe, expect, it, vi } from 'vitest';
import { armsLoader, isDriven, moduleGroups } from './modules.ts';
import { skinSource } from './skin.ts';
import { gun } from './testGuns.ts';

const BASE = 'https://ships.example/';
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const MODEL = { mesh: 'm', set: 's', clip: null, locator: 'locator_turret_' };
const INDEX = {
  types: { 486: 0, 2410: 1 },
  models: [
    { ...MODEL, weapon: 'auto-weapon.1' },
    { ...MODEL, locator: 'locator_launcher_' },
  ],
  modules: { propulsion: [434, 440], cycles: { 486: 3 } },
};
const fetchMock = vi.fn();
let files: Record<string, unknown>;
let source: ReturnType<typeof skinSource>;

beforeEach(() => {
  files = {
    'skins.json': {
      types: { 587: ['mf4_t1', 'minmatarbase'] },
      hulls: {},
      factions: {},
      turrets: { mf4_t1: 'mounts' },
      turretIndex: 'index',
    },
    'turrets/index.json': INDEX,
    'turrets/mounts.json': {
      locator_turret_: [
        [1, 0, ...IDENTITY],
        [2, 0, ...IDENTITY],
      ],
      locator_launcher_: [[1, 0, ...IDENTITY]],
    },
    'turrets/auto-weapon.1.json': gun(),
    'effects/cloud.webp': 'c',
    'effects/falloff.webp': 'f',
    'effects/noise.webp': 'n',
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    const file = files[url.slice(BASE.length)];
    if (file === undefined) return new Response(null, { status: 404 });
    return typeof file === 'string' ? new Response(file) : Response.json(file);
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('createImageBitmap', async () => ({ close: vi.fn() }));
  source = skinSource(BASE);
});

const asked = () => fetchMock.mock.calls.map(([url]) => (url as string).slice(BASE.length));

describe('moduleGroups', () => {
  it('names the kinds this ship and fit can show', async () => {
    const fit = { highSlots: [486, null, 2410], modules: [440, 1234] };
    expect(await moduleGroups(source, 587, fit)).toEqual([
      { kind: 'guns', highSlots: [0], modules: [486] },
      { kind: 'propulsion', highSlots: [], modules: [440] },
    ]);
    expect(asked().filter((file) => /weapon|effects/.test(file))).toEqual([]);
  });

  it('leaves out a gun with no mount on the hull, a launcher and an unknown module', async () => {
    expect(
      await moduleGroups(source, 587, { highSlots: [2410, 486, 486, 486], modules: [1234] })
    ).toEqual([{ kind: 'guns', highSlots: [1, 2], modules: [486] }]);
    expect(await moduleGroups(source, 587, {})).toEqual([]);
  });

  it('names nothing on files built before modules could run', async () => {
    const { modules: _, ...old } = INDEX;
    files['turrets/index.json'] = { ...old, models: [MODEL, MODEL] };
    const fit = { highSlots: [486], modules: [440] };
    expect(await moduleGroups(source, 587, fit)).toEqual([]);
    expect(await isDriven(source, [440])).toBe(false);
  });
});

describe('armsLoader', () => {
  it('loads a weapon with its maps once', async () => {
    const load = armsLoader(BASE, new AbortController().signal);
    const [one, two] = await Promise.all([load('auto-weapon.1'), load('auto-weapon.1')]);
    expect(one).toBe(two);
    expect(one!.maps).toHaveLength(3);
    expect(asked()).toHaveLength(4);
  });

  it('tries again after a map failed, and closes the maps with the ship', async () => {
    const ship = new AbortController();
    const load = armsLoader(BASE, ship.signal);
    delete files['effects/noise.webp'];
    await expect(load('auto-weapon.1')).rejects.toThrow('404');
    files['effects/noise.webp'] = 'n';
    const arms = await load('auto-weapon.1');
    ship.abort();
    await Promise.resolve();
    for (const map of arms!.maps) expect((map as ImageBitmap).close).toHaveBeenCalled();
  });
});
