import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

const { showShip, loadFiles, loadSkin, closeFiles } = vi.hoisted(() => ({
  showShip: vi.fn(),
  loadFiles: vi.fn(),
  loadSkin: vi.fn(),
  closeFiles: vi.fn(),
}));
vi.mock('./show.ts', () => ({ showShip }));
vi.mock('./load.ts', () => ({ loadFiles, closeFiles, loadFaces: vi.fn() }));
vi.mock('./skin.ts', async (real) => ({ ...(await real<object>()), loadSkin }));

const { createHologram } = await import('./index.ts');

const TENGU = 29984;
const row = (variant: string) => ({ mesh: `m${variant}.a`, normalMaps: [], look: `l${variant}.a` });
const answers: Record<string, unknown> = {
  'ships.json': {
    types: { [TENGU]: 'csc1_t3' },
    hulls: { csc1_t3: { mesh: 'plain.a', normalMaps: [] } },
    bodies: { csc1_t3: 'list.a' },
  },
  'bodies/list.a.json': {
    subsystems: { 1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [4, 1], 5: [1, 2] },
    bodies: { 1111: row('1111'), 2111: row('2111') },
  },
  'bodies/l1111.a.json': {},
  'bodies/l2111.a.json': {},
  'skins.json': { types: { [TENGU]: ['csc1_t3', 'caldaribase'] }, hulls: {}, factions: {} },
};
const shown = { partCount: 1, applySkin: vi.fn(), setBody: vi.fn() };
const FIRST = [1, 2, 3, 4];
const OTHER = [5, 2, 3, 4];
const skinOf = (hull: string) => ({ hull, omitted: { siege: false, bends: false } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const found = answers[url.replace('https://s.example/', '')];
      return {
        ok: found !== undefined,
        status: found ? 200 : 404,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => found,
      };
    })
  );
  showShip.mockResolvedValue(shown);
  shown.setBody.mockResolvedValue(undefined);
  loadFiles.mockImplementation(async (ships) => ({
    mesh: ships.ship(TENGU).mesh,
    hull: { parts: [1, 2] },
  }));
  loadSkin.mockImplementation(async (source) => skinOf((await source.index()).types[TENGU][0]));
});

const show = async (subsystems?: number[]) => {
  const view = await createHologram({ baseUrl: 'https://s.example' }).show(
    {} as HTMLCanvasElement,
    TENGU,
    { subsystems }
  );
  await view.designReport();
  return view;
};
const mesh = (variant: string) => `https://s.example/hulls/m${variant}.a.hull`;

it('opens with the body of the fitted subsystems and its skin', async () => {
  await show(FIRST);
  expect(showShip.mock.calls[0]![1].ship(TENGU).mesh).toBe(mesh('1111'));
  expect(loadFiles).not.toHaveBeenCalled();
  expect(shown.applySkin.mock.calls[0]![0]).toMatchObject({ hull: 'csc1_t3_1111' });
});

it('opens with the ship own hull without them, as the client does', async () => {
  await show();
  expect(showShip.mock.calls[0]![1].ship(TENGU).mesh).toBe('https://s.example/hulls/plain.a.hull');
  expect(shown.applySkin.mock.calls[0]![0]).toMatchObject({ hull: 'csc1_t3' });
});

it('draws the other body when a subsystem changes, with its own part count', async () => {
  const view = await show(FIRST);
  await view.setSubsystems(OTHER);
  const [files, , skin] = shown.setBody.mock.calls[0]!;
  expect([files.mesh, skin.hull]).toEqual([mesh('2111'), 'csc1_t3_2111']);
  expect(loadSkin.mock.calls.at(-1)![2]).toBe(2);
  await view.setSubsystems([...OTHER].reverse());
  expect(shown.setBody).toHaveBeenCalledTimes(1);
});

it('goes back to the own hull when a subsystem is taken out', async () => {
  const view = await show(FIRST);
  await view.setSubsystems([1, 2, 3]);
  expect(shown.setBody.mock.calls[0]![2]).toMatchObject({ hull: 'csc1_t3' });
});

it('draws only the last of several quick changes, and frees the files of the rest', async () => {
  const view = await show(FIRST);
  await Promise.all([view.setSubsystems([1, 2, 3]), view.setSubsystems(OTHER)]);
  expect(shown.setBody.mock.calls.map(([, , skin]) => skin.hull)).toEqual(['csc1_t3_2111']);
  let arrive = (_: unknown) => {};
  loadFiles.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
  const late = view.setSubsystems(FIRST);
  await vi.waitFor(() => expect(loadFiles).toHaveBeenCalledTimes(2));
  await view.setSubsystems(OTHER);
  const files = { hull: { parts: [] } };
  arrive(files);
  await late;
  await vi.waitFor(() => expect(closeFiles).toHaveBeenCalledWith(files));
  expect(shown.setBody).toHaveBeenCalledTimes(1);
  expect(shown.applySkin.mock.calls.at(-1)![0]).toMatchObject({ hull: 'csc1_t3_2111' });
});

it('keeps the body it has when the next one does not load, and tries again when asked', async () => {
  const view = await show(FIRST);
  loadFiles.mockRejectedValueOnce(new Error('offline'));
  await view.setSubsystems(OTHER);
  expect(shown.setBody).not.toHaveBeenCalled();
  await view.setSubsystems(OTHER);
  expect(shown.setBody).toHaveBeenCalledTimes(1);
});

it('puts a SKIN chosen meanwhile on the body that is coming', async () => {
  const view = await show(FIRST);
  await Promise.all([view.setSubsystems(OTHER), vi.waitFor(() => expect(loadFiles).toHaveBeenCalled()).then(() => view.setSkin(null))]);
  expect(shown.setBody).toHaveBeenCalledTimes(1);
  expect(shown.setBody.mock.calls[0]![2]).toMatchObject({ hull: 'csc1_t3_2111' });
});

it("opens with the ship's own hull when the body does not load", async () => {
  showShip.mockRejectedValueOnce(new Error('404'));
  await show(FIRST);
  expect(showShip.mock.lastCall![1].ship(TENGU).mesh).toBe('https://s.example/hulls/plain.a.hull');
  expect(shown.applySkin.mock.calls[0]![0]).toMatchObject({ hull: 'csc1_t3' });
});

it('does not hide a failure of the own hull', async () => {
  showShip.mockRejectedValue(new Error('404'));
  await expect(show(FIRST)).rejects.toThrow('404');
  expect(showShip).toHaveBeenCalledTimes(2);
});

const own = { at: { locator_turret_: [[1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 0, 1]] } };
const none = { locator_turret_: [[1, 0, ...new Array<number>(16).fill(0)]] };
const fitMounts = { locator_turret_: [1, 2].map((group) => [group, ...own.at.locator_turret_[0]!.slice(1)]) };

describe('the mounts of the high slots', () => {
  const GUN = 2410;
  const answer = (name: string, value: unknown) => {
    const before = answers[name];
    answers[name] = value;
    onTestFinished(() => void (before === undefined ? delete answers[name] : (answers[name] = before)));
  };
  beforeEach(() => {
    const skins = answers['skins.json'] as object;
    answer('skins.json', { ...skins, turrets: { csc1_t3: 'own.a' }, turretIndex: 'index.a' });
    answer('bodies/l1111.a.json', { turrets: { csc1_t3_1111: 'body.a' } });
    answer('turrets/body.a.json', fitMounts);
    answer('turrets/own.a.json', none);
    answer('turrets/index.a.json', {
      types: { [GUN]: 0 },
      models: [{ mesh: 'gun', set: 'gun', locator: 'locator_turret_', weapon: 'gun.a' }],
    });
  });
  const slots = async (subsystems?: number[]) => {
    const groups = await createHologram({ baseUrl: 'https://s.example' }).modulesFor(TENGU, {
      highSlots: [GUN, GUN],
      subsystems,
    });
    return groups.flatMap((group) => group.slots);
  };

  it('are those of the body the four subsystems make', async () => {
    expect(await slots(FIRST)).toEqual([0, 1]);
  });

  it.each([[[]], [[1]], [[1, 2, 3]]])('are not those of a part of a fit: %j', async (ids) => {
    expect(await slots(ids)).toEqual([]);
  });

  it('are those the standard hull has of its own', async () => {
    answer('turrets/own.a.json', own.at);
    expect(await slots([1, 2, 3])).toEqual([0]);
  });

  it('are those of the standard hull in a build without bodies', async () => {
    const { bodies: _, ...older } = answers['ships.json'] as Record<string, unknown>;
    answer('ships.json', older);
    expect(await slots(FIRST)).toEqual([]);
  });

  it('follow a refit from four to three and back', async () => {
    const view = await show(FIRST);
    const mounted = async (loaders: { turrets: (slots: number[]) => Promise<unknown[]> }) =>
      loaders.turrets([GUN, GUN]);
    await view.setSubsystems([1, 2, 3]);
    await view.setSubsystems(FIRST);
    const asked = () =>
      vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((url) => /turrets\/(own|body)/.test(url));
    const [three, four] = shown.setBody.mock.calls.map(([, loaders]) => loaders);
    await mounted(three);
    expect(asked()).toEqual(['https://s.example/turrets/own.a.json']);
    await mounted(four);
    expect(asked().at(-1)).toBe('https://s.example/turrets/body.a.json');
  });
});
