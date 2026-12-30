import { beforeEach, describe, expect, it, vi } from 'vitest';
import { armsLoader, moduleGroups } from './modules.ts';
import { skinSource } from './skin.ts';
import { gun } from './testGuns.ts';

const BASE = 'https://ships.example/';
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const MODEL = { mesh: 'm', set: 's', clip: null, locator: 'locator_turret_' };
const INDEX = {
  types: { 482: 0, 486: 0, 2410: 1 },
  models: [
    { ...MODEL, weapon: 'auto-weapon.1' },
    { ...MODEL, locator: 'locator_launcher_' },
  ],
  modules: {
    kinds: { mining: [482], propulsion: [434, 440], shieldBooster: [400], damageControl: [3, 4] },
    cycles: { 486: 3 },
    looks: { 3: 'damageControl', 4: 'vanguardControl' },
    files: { tank: 'tank.1', damageControl: 'damageControl.1' },
  },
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
      { kind: 'guns', slots: [0], modules: [486] },
      { kind: 'propulsion', slots: [], modules: [440] },
    ]);
    expect(asked().filter((file) => /weapon|effects/.test(file))).toEqual([]);
  });

  it('leaves out a gun with no mount on the hull, a launcher and an unknown module', async () => {
    expect(
      await moduleGroups(source, 587, { highSlots: [2410, 486, 486, 486], modules: [1234] })
    ).toEqual([{ kind: 'guns', slots: [1, 2], modules: [486] }]);
    expect(await moduleGroups(source, 587, {})).toEqual([]);
  });

  it('keeps what is aimed at an asteroid apart from the guns', async () => {
    expect(await moduleGroups(source, 587, { highSlots: [486, 482] })).toEqual([
      { kind: 'guns', slots: [0], modules: [486] },
      { kind: 'mining', slots: [1], modules: [482] },
    ]);
  });

  it('puts a repairer on a turret and one without in the same kind', async () => {
    const { modules } = INDEX;
    files['turrets/index.json'] = {
      ...INDEX,
      modules: {
        ...modules,
        kinds: { ...modules.kinds, remoteRepair: [482, 3536, 3537] },
        looks: { ...modules.looks, 3536: 'remoteArmor', 3537: 'remoteHull' },
        files: { ...modules.files, remoteArmor: 'remoteArmor.1' },
      },
    };
    const kinds = (highSlots: number[]) => moduleGroups(source, 587, { highSlots });
    expect(await kinds([486, 3536])).toEqual([
      { kind: 'guns', slots: [0], modules: [486] },
      { kind: 'remoteRepair', slots: [], modules: [3536] },
    ]);
    expect(await kinds([3537])).toEqual([]);
  });

  it('names what runs on the ship itself, in one order', async () => {
    const fit = { highSlots: [null], modules: [3, 11644, 400, 440, 400, 4] };
    expect(await moduleGroups(source, 587, fit)).toEqual([
      { kind: 'propulsion', slots: [], modules: [440] },
      { kind: 'shieldBooster', slots: [], modules: [400] },
      { kind: 'damageControl', slots: [], modules: [3] },
    ]);
  });

  it('names nothing on files built before modules could run', async () => {
    const { modules: _, ...old } = INDEX;
    files['turrets/index.json'] = { ...old, models: [MODEL, MODEL] };
    const fit = { highSlots: [486], modules: [440] };
    expect(await moduleGroups(source, 587, fit)).toEqual([]);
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
