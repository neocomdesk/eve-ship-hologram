import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShipSet } from './ships.ts';

const showShip = vi.fn();
vi.mock('./show.ts', () => ({ showShip }));

const { createHologram } = await import('./index.ts');
const { shipFiles } = await import('./files.ts');

const BASE = 'https://ships.example/v3/';
const SHIPS = {
  types: { 587: 'mf4_t1' },
  hulls: { mf4_t1: { mesh: 'mf4_t1.abcd1234', normalMaps: ['mf4_ngm.0011aabb'] } },
};
const SKINS = {
  types: { 587: ['mf4_t1', 'minmatarbase'] },
  hulls: { mf4_t1: [null, null] },
  factions: { minmatarbase: { glow: [1, 0, 0], materials: [] } },
};
const fetchMock = vi.fn();
const applySkin = vi.fn();
const setStance = vi.fn();
const setWarp = vi.fn();
const setSiege = vi.fn();
const setBackground = vi.fn();
const setSun = vi.fn();
const setDirt = vi.fn();
const capture = vi.fn();

function answer(skins: unknown = SKINS, shipsOk = true) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith('ships.json'))
      return { ok: shipsOk, status: shipsOk ? 200 : 503, json: async () => SHIPS };
    if (url.endsWith('skins.json'))
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => skins,
      };
    return { ok: false, status: 404 };
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  showShip.mockReset();
  applySkin.mockReset();
  setStance.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setWarp.mockReset();
  setSiege.mockReset();
  setBackground.mockReset();
  capture.mockReset();
  showShip.mockResolvedValue({
    partCount: 2,
    applySkin,
    setStance,
    setWarp,
    setSiege,
    setExpanded: vi.fn(),
    setBackground,
    setSun,
    setDirt,
    capture,
  });
});

describe('createHologram', () => {
  it('reads ships.json once and finds each type’s hull under the base URL', async () => {
    answer();
    const hologram = createHologram({ baseUrl: 'https://ships.example/v3' });
    expect(await hologram.hasShip(587)).toBe(true);
    expect(await hologram.hasShip(1)).toBe(false);
    const canvas = {} as HTMLCanvasElement;
    await hologram.show(canvas, 587);
    expect(fetchMock.mock.calls.filter(([url]) => url === `${BASE}ships.json`)).toHaveLength(1);
    const ships = showShip.mock.calls[0]?.[1] as ShipSet;
    expect(ships.ship(587)).toEqual({
      mesh: `${BASE}hulls/mf4_t1.abcd1234.hull`,
      normalMaps: [`${BASE}normals/mf4_ngm.0011aabb.webp`],
    });
    expect(ships.backdrop.grid).toBe(`${BASE}backdrop/grid.webp`);
  });

  it('takes the backdrop from its own folder when given one', async () => {
    answer();
    await createHologram({ baseUrl: BASE, backdropUrl: '/hologram' }).show(
      {} as HTMLCanvasElement,
      587
    );
    const ships = showShip.mock.calls[0]?.[1] as ShipSet;
    expect(ships.backdrop.nebula[5]).toBe('/hologram/nebula-5.webp');
  });

  it('names the six faces of a sky under the backdrop folder', async () => {
    answer();
    await createHologram({ baseUrl: BASE, backdropUrl: '/hologram' }).show(
      {} as HTMLCanvasElement,
      587
    );
    const ships = showShip.mock.calls[0]?.[1] as ShipSet;
    expect(ships.backdrop.sky('amarr')).toEqual(
      [0, 1, 2, 3, 4, 5].map((i) => `/hologram/sky-amarr-${i}.webp`)
    );
  });

  it('starts transparent when asked, and switches the background after, fading when animated', async () => {
    answer();
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      background: 'transparent',
    });
    expect(showShip.mock.calls[0]?.[3]).toMatchObject({ transparent: true });
    await view.setBackground('default');
    expect(setBackground).toHaveBeenLastCalledWith(null, false, true);
    await view.setBackground('transparent');
    expect(setBackground).toHaveBeenLastCalledWith(null, true, true);
  });

  it('starts with the sun it is given, moves it, and puts it back', async () => {
    answer();
    const low = { direction: 90, height: 5 };
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      sun: low,
    });
    expect(showShip.mock.calls[0]?.[3]).toMatchObject({ sun: low });
    view.setSun({ direction: 180, height: 45 });
    expect(setSun).toHaveBeenLastCalledWith({ direction: 180, height: 45 });
    view.setSun(null);
    expect(setSun).toHaveBeenLastCalledWith(null);
  });

  it('offers dirt for a hull with a dirt map, and passes the level on', async () => {
    const known = (hull: string) => ({
      ...SKINS,
      types: { 587: [hull, 'minmatarbase'], 588: ['bare', 'minmatarbase'] },
      hulls: { [hull]: ['plain', 'mapped'], bare: ['plain', null] },
      surfaces: { mapped: 'mapped.s' },
    });
    answer(known('mf4_t1'));
    const hologram = createHologram({ baseUrl: BASE });
    await expect(hologram.hasDirt(587)).resolves.toBe(true);
    await expect(hologram.hasDirt(588)).resolves.toBe(false);
    await expect(hologram.hasDirt(9)).resolves.toBe(false);
    const view = await hologram.show({} as HTMLCanvasElement, 587, { dirt: -2 });
    expect(showShip.mock.calls[0]?.[3]).toMatchObject({ dirt: -2 });
    view.setDirt(0.5);
    expect(setDirt).toHaveBeenLastCalledWith(0.5);
    view.setDirt(null);
    expect(setDirt).toHaveBeenLastCalledWith(null);
    answer(known('wd1_t1'));
    await expect(createHologram({ baseUrl: BASE }).hasDirt(587)).resolves.toBe(false);
  });

  it('tells which logos the hull of a type has a banner for', async () => {
    const banner = (usage: number) => [usage, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0];
    const skins = {
      ...SKINS,
      types: { 587: ['both', 'a'], 588: ['one', 'a'], 589: ['both', 'other'], 590: ['none', 'a'] },
      bannerLook: {
        maps: ['m1', 'm2', 'm3'],
        layer1: [1, 1, 0, 0],
        layer2: [1, 1, 0, 0],
        scroll: [0, 0, 0, 0],
        color: [1, 1, 1],
      },
      banners: {
        both: { a: { items: [banner(1), banner(0), banner(1)] } },
        one: { a: { items: [banner(1), [0, 'broken']] } },
      },
    };
    answer(skins);
    const hologram = createHologram({ baseUrl: BASE });
    const none = { corporation: false, alliance: false };
    await expect(hologram.logosFor(587)).resolves.toEqual({ corporation: true, alliance: true });
    await expect(hologram.logosFor(588)).resolves.toEqual({ corporation: true, alliance: false });
    for (const typeId of [589, 590, 9])
      await expect(hologram.logosFor(typeId)).resolves.toEqual(none);
    answer({ ...skins, bannerLook: undefined });
    await expect(createHologram({ baseUrl: BASE }).logosFor(587)).resolves.toEqual(none);
  });

  it('switches without a fade when the view is not animated', async () => {
    answer();
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      animate: false,
    });
    await view.setBackground('transparent');
    expect(setBackground).toHaveBeenLastCalledWith(null, true, false);
  });

  it('asks for the studio a transparent background mirrors', async () => {
    answer();
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await view.setBackground('transparent');
    const asked = fetchMock.mock.calls.map(([url]) => String(url));
    expect(asked.filter((url) => url.includes('studio'))).toEqual(
      [0, 1, 2, 3, 4, 5].map((i) => `${BASE}backdrop/studio-${i}.webp`)
    );
    expect(setBackground).toHaveBeenLastCalledWith(null, true, true);
  });

  it('does not hold show for the starting sky, and fades it in when it has loaded', async () => {
    answer();
    await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      background: 'amarr',
    });
    expect(showShip.mock.calls[0]?.[3]).toMatchObject({ transparent: true });
    await vi.waitFor(() => expect(setBackground).toHaveBeenCalledTimes(1));
    expect(setBackground).toHaveBeenLastCalledWith(null, false, true);
  });

  it('asks for skins.json only once the ship is on screen', async () => {
    answer();
    const asked = () => fetchMock.mock.calls.filter(([url]) => url === `${BASE}skins.json`);
    let shown!: () => void;
    showShip.mockReturnValue(
      new Promise((resolve) => (shown = () => resolve({ partCount: 2, applySkin })))
    );
    const hologram = createHologram({ baseUrl: BASE });
    const listing = hologram.skinsFor(587);
    const showing = hologram.show({} as HTMLCanvasElement, 587);
    await vi.waitFor(() => expect(showShip).toHaveBeenCalled());
    expect(asked()).toHaveLength(0);
    shown();
    await showing;
    await listing;
    expect(asked()).toHaveLength(1);
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalled());
  });

  it('falls back to the nebula when a sky cannot be fetched, even from transparent', async () => {
    answer();
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      background: 'transparent',
    });
    await view.setBackground('amarr');
    expect(setBackground).toHaveBeenLastCalledWith(null, false, true);
  });

  it('resolves setSkin once the skin is on, and also when it is superseded', async () => {
    answer();
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalled());
    const first = view.setSkin(null);
    const second = view.setSkin(null);
    await expect(Promise.all([first, second])).resolves.toBeDefined();
    expect(applySkin).toHaveBeenCalled();
  });

  it('hands capture to the ship', async () => {
    answer();
    const blob = new Blob(['x']);
    capture.mockResolvedValue(blob);
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await expect(view.capture()).resolves.toBe(blob);
  });

  it('tries ships.json again after it failed', async () => {
    answer(SKINS, false);
    const hologram = createHologram({ baseUrl: BASE });
    await expect(hologram.hasShip(587)).rejects.toThrow('ships.json: 503');
    answer();
    await expect(hologram.hasShip(587)).resolves.toBe(true);
  });

  it('passes the mode and options on, then fills in the skin, animated', async () => {
    answer();
    const signal = new AbortController().signal;
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      signal,
      stance: 'defense',
      glide: false,
    });
    const options = showShip.mock.calls[0]?.[3];
    expect(options).toMatchObject({ signal, stance: 'defense', glide: false });
    await expect(options.pose).resolves.toMatchObject({ spins: null, lights: [] });
    await expect(options.stances).resolves.toBeNull();
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalledWith(expect.any(Object), true, false, true));
    view.setStance('propulsion');
    expect(setStance).toHaveBeenLastCalledWith('propulsion', true);
    await expect(options.warps).resolves.toBeNull();
    view.setWarp(true);
    expect(setWarp).toHaveBeenLastCalledWith(true, true);
  });

  it('offers siege only for a hull with a siege pose, and passes the toggle on', async () => {
    answer({ ...SKINS, siege: { mf4_t1: 'mf4_t1.ab' } });
    const hologram = createHologram({ baseUrl: BASE });
    await expect(hologram.hasSiege(587)).resolves.toBe(true);
    await expect(hologram.hasSiege(9)).resolves.toBe(false);
    const view = await hologram.show({} as HTMLCanvasElement, 587, { siege: true });
    expect(showShip.mock.calls[0]![3]).toMatchObject({ siege: true });
    view.setSiege(false, false);
    expect(setSiege).toHaveBeenLastCalledWith(false, false);
  });

  it('loads what a compact view left out, quietly, once it can show it', async () => {
    answer({
      ...SKINS,
      pointLightsInSiege: { mf4_t1: { minmatarbase: [] } },
    });
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      compact: true,
    });
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalledTimes(1));
    view.setSiege(true);
    await vi.waitFor(() =>
      expect(applySkin).toHaveBeenLastCalledWith(expect.any(Object), true, true, true)
    );
    view.setExpanded(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(applySkin).toHaveBeenCalledTimes(2);
  });

  it('offers warp for every ship it can draw, and names the warp pose separately', async () => {
    answer({ ...SKINS, warps: { mf4_t1: 'mf4_t1.ab' } });
    const hologram = createHologram({ baseUrl: BASE });
    await expect(hologram.hasWarpClip(587)).resolves.toBe(true);
    await expect(hologram.hasWarpClip(9)).resolves.toBe(false);
    await expect(hologram.hasWarp(587)).resolves.toBe(true);
    await expect(hologram.hasWarp(9)).resolves.toBe(false);
    answer();
    const bare = createHologram({ baseUrl: BASE });
    await expect(bare.hasWarpClip(587)).resolves.toBe(false);
    await expect(bare.hasWarp(587)).resolves.toBe(true);
  });

  it('wears a SKINR design, and reads the design file only then', async () => {
    const own = { diffuse: [0, 0, 0], fresnel: [0, 0, 0], dust: [0, 0, 0], gloss: 1 };
    const coat = { ...own, gloss: 7 };
    answer({
      ...SKINS,
      factions: { minmatarbase: { glow: [1, 0, 0], materials: [own, own, own, own] } },
      designs: 'designs.ab12',
    });
    const others = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('paints/designs.ab12.json')
        ? {
            ok: true,
            status: 200,
            json: async () => ({
              types: { 587: 500002 },
              slots: { 500002: [4, 3, 2, 1] },
              materials: { 10: coat },
              patterns: {},
            }),
          }
        : others(url)
    );
    const asked = () => fetchMock.mock.calls.filter(([url]) => url.includes('designs.')).length;
    const worn = () => applySkin.mock.lastCall![0].colors.materials.map((m: { gloss: number }) => m.gloss);
    const design = {
      ship_type_id: 587,
      layout: { slots: [{ id: 1, configuration: { nanocoating: { id: 10 } } }] },
    };
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalledTimes(1));
    expect(asked()).toBe(0);
    expect(await view.designReport()).toBeNull();
    expect(await view.setDesign(design, false)).toEqual({ result: 'drawn' });
    expect(await view.designReport()).toEqual({ result: 'drawn' });
    expect(applySkin).toHaveBeenLastCalledWith(expect.any(Object), true, false, false);
    expect(worn()).toEqual([1, 1, 1, 7]);
    expect(await view.setDesign({ ...design, ship_type_id: 1 })).toEqual({
      result: 'refused',
      reason: 'other-hull',
    });
    expect(worn()).toEqual([1, 1, 1, 1]);
    const replaced = view.setDesign(design);
    expect(await view.setDesign({ ...design, layout: { slots: [...design.layout.slots, { id: 2, configuration: { nanocoating: { id: 99 } } }] } })).toEqual({
      result: 'partial',
      missing: ['unknown-material'],
    });
    expect(await replaced).toBeNull();
    await view.setSkin(null);
    expect(await view.designReport()).toBeNull();
    applySkin.mockClear();
    await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, { design });
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalled());
    expect(worn()).toEqual([1, 1, 1, 7]);
  });

  it('says a design is unavailable when its file cannot be read', async () => {
    answer({ ...SKINS, designs: 'designs.ab12' });
    const design = { ship_type_id: 587, layout: { slots: [] } };
    const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, { design });
    expect(await view.designReport()).toEqual({ result: 'refused', reason: 'unavailable' });
  });

  describe('when a load fails', () => {
    const own = { diffuse: [0, 0, 0], fresnel: [0, 0, 0], dust: [0, 0, 0], gloss: 1 };
    const design = {
      ship_type_id: 587,
      layout: { slots: [{ id: 1, configuration: { nanocoating: { id: 10 } } }] },
    };
    const serve = () => {
      answer({
        ...SKINS,
        factions: { minmatarbase: { glow: [1, 0, 0], materials: [own, own, own, own] } },
        pointLightsInSiege: { mf4_t1: { minmatarbase: [] } },
        designs: 'designs.ab12',
      });
      const others = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url: string) => {
        if (!url.includes('designs.')) return others(url);
        const file = {
          types: { 587: 500002 },
          slots: { 500002: [4, 3, 2, 1] },
          materials: { 10: { ...own, gloss: 7 } },
          patterns: {},
        };
        return { ok: true, status: 200, json: async () => file };
      });
    };
    const showing = async (options = {}) => {
      const loadSkin = vi.spyOn(await import('./skin.ts'), 'loadSkin');
      const view = await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, options);
      return { view, loadSkin };
    };

    it('says the design is unavailable, not that the hull has no paint', async () => {
      serve();
      const { view, loadSkin } = await showing();
      await view.designReport();
      applySkin.mockClear();
      loadSkin.mockRejectedValueOnce(new TypeError('offline'));
      expect(await view.setDesign(design)).toEqual({ result: 'refused', reason: 'unavailable' });
      expect(applySkin).not.toHaveBeenCalled();
      loadSkin.mockResolvedValueOnce(null);
      expect(await view.setDesign(design)).toEqual({ result: 'refused', reason: 'hull-unpainted' });
    });

    it('keeps the design and its report when the rest of a compact view does not load', async () => {
      serve();
      const { view, loadSkin } = await showing({ compact: true, design });
      expect(await view.designReport()).toEqual({ result: 'drawn' });
      applySkin.mockClear();
      loadSkin.mockRejectedValueOnce(new TypeError('offline'));
      view.setSiege(true);
      await vi.waitFor(() => expect(loadSkin.mock.lastCall![6]).toMatchObject({ siege: true }));
      expect(await view.designReport()).toEqual({ result: 'drawn' });
      expect(applySkin).not.toHaveBeenCalled();
      view.setSiege(true);
      await vi.waitFor(() => expect(applySkin).toHaveBeenCalledTimes(1));
      expect(await view.designReport()).toEqual({ result: 'drawn' });
    });

    it('fetches the paint of a SKIN once, so the rest of a compact view cannot lose it', async () => {
      serve();
      const others = fetchMock.getMockImplementation()!;
      const coat = Array.from({ length: 4 }, () => ({ ...own, gloss: 7 }));
      const files: Record<string, unknown> = {
        'paints/index.1.json': { types: { 587: [[1, 'Red', 5]] }, files: { 5: 'red.1' } },
        'paints/red.1.json': { materials: coat },
      };
      fetchMock.mockImplementation(async (url: string) => {
        const file = files[url.slice(BASE.length)];
        if (file) return { ok: true, status: 200, json: async () => file };
        const answered = await others(url);
        if (!url.endsWith('skins.json')) return answered;
        return { ...answered, json: async () => ({ ...(await answered.json()), paints: 'index.1' }) };
      });
      const { view } = await showing({ compact: true, skin: 5 });
      await vi.waitFor(() => expect(applySkin).toHaveBeenCalledTimes(1));
      delete files['paints/red.1.json'];
      view.setSiege(true);
      await vi.waitFor(() => expect(applySkin).toHaveBeenCalledTimes(2));
      expect(applySkin.mock.lastCall![0].colors.materials[0].gloss).toBe(7);
    });
  });

  it('fills in at once when not animated, and keeps the bare hull without a skin', async () => {
    answer();
    await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587, {
      animate: false,
    });
    await vi.waitFor(() => expect(applySkin).toHaveBeenCalledWith(expect.any(Object), false, false, false));

    applySkin.mockClear();
    answer({ ...SKINS, types: {} });
    await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(applySkin).not.toHaveBeenCalled();
  });

  it('shows the hull without its pose when skins.json cannot be read', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('ships.json')
        ? { ok: true, status: 200, json: async () => SHIPS }
        : { ok: false, status: 503 }
    );
    await createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 587);
    await expect(showShip.mock.calls[0]?.[3].pose).resolves.toBeNull();
  });

  it('rejects when the ship cannot be shown, so the page can fall back', async () => {
    answer();
    showShip.mockRejectedValue(new Error('No hologram for type 1'));
    await expect(
      createHologram({ baseUrl: BASE }).show({} as HTMLCanvasElement, 1)
    ).rejects.toThrow('No hologram for type 1');
  });
});

describe('shipFiles', () => {
  it('adds the trailing slash a folder URL lacks', () => {
    expect(shipFiles(SHIPS, { baseUrl: 'https://ships.example/v3' })).toContain(
      `${BASE}backdrop/grid.webp`
    );
  });

  it('lists ships.json, the backdrop and every hull file once', () => {
    expect(shipFiles(SHIPS, { baseUrl: BASE, backdropUrl: '/hologram/' })).toEqual([
      `${BASE}ships.json`,
      ...[0, 1, 2, 3, 4, 5].map((i) => `/hologram/nebula-${i}.webp`),
      '/hologram/grid.webp',
      `${BASE}hulls/mf4_t1.abcd1234.hull`,
      `${BASE}normals/mf4_ngm.0011aabb.webp`,
    ]);
  });
});
