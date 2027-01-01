// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showShip } from './show.ts';
import type { ShipSet } from './ships.ts';
import { gun } from './testGuns.ts';
import type { PlacedTurrets } from './turretLoad.ts';

const { scene, ghost, createScene, renew, closeFiles } = vi.hoisted(() => {
  const scene = {
    skinned: false,
    foggy: false,
    draw: vi.fn(),
    shifting: vi.fn(() => false),
    playing: vi.fn(() => false),
    setTransition: vi.fn(),
    setLite: vi.fn(),
    setStance: vi.fn(),
    setWarp: vi.fn(),
    setSiege: vi.fn(),
    setSun: vi.fn(),
    setDirt: vi.fn(),
    setTurrets: vi.fn(),
    setGuns: vi.fn(),
    setThrottle: vi.fn(),
    setModules: vi.fn(),
    arm: vi.fn(),
  };
  const ghost = {
    draw: vi.fn(),
    shifting: () => false,
    setPadding: vi.fn(),
    setBackground: vi.fn(),
    setSky: vi.fn(),
  };
  return { scene, ghost, createScene: vi.fn(() => scene), renew: vi.fn(), closeFiles: vi.fn() };
});

vi.mock('./scene.ts', () => ({ createScene, SCENE_SHADERS: [] }));
vi.mock('./ghost.ts', () => ({ createGhost: () => ghost, GHOST_SHADERS: [] }));
vi.mock('./gl.ts', () => ({ compileAhead: () => Promise.resolve(), LIGHT_SAMPLES: 4 }));
vi.mock('./skin.ts', () => ({ skinBitmaps: () => [] }));
vi.mock('./skinSwitch.ts', async (original) => ({
  ...(await original<typeof import('./skinSwitch.ts')>()),
  layerLook: () => '',
}));
vi.mock('./renew.ts', () => ({ trackResources: () => renew }));
vi.mock('./load.ts', () => ({
  closeFiles,
  loadFiles: () =>
    Promise.resolve({
      hull: { radius: 1, size: 1, parts: [] },
      normalMaps: [],
      grid: { close() {} },
      nebula: Promise.resolve([]),
    }),
}));

const canvas = () => {
  const made = document.createElement('canvas');
  const gl = { isContextLost: () => false, getExtension: () => null };
  made.getContext = (() => gl) as unknown as typeof made.getContext;
  made.toBlob = (done) => done(new Blob());
  return made;
};

describe('idle animation', () => {
  let queued: ((now: number) => void)[] = [];
  beforeEach(() => {
    vi.clearAllMocks();
    queued = [];
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    class Observer {
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', Observer);
    vi.stubGlobal('IntersectionObserver', Observer);
    vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => queued.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  let now = 0;
  const frames = async (count: number, every: number) => {
    for (let i = 0; i < count; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      now += every;
      queued.splice(0).forEach((run) => run(now));
    }
  };
  const animated = async (more: Partial<Parameters<typeof showShip>[3]>) => {
    const view = await showShip(canvas(), {} as ShipSet, 587, {
      signal: new AbortController().signal,
      controls: null,
      compact: true,
      ...more,
    });
    await frames(8, 34);
    Object.assign(scene, { setSkin: () => 1, setOpaques() {}, setLayers() {}, setSweep() {}, setFill() {}, setAlive() {} });
    await view.applySkin({} as never, true);
    await frames(60, 34);
    return view;
  };

  it('keeps drawing an animated ship', async () => {
    await animated({});
    expect(queued).toHaveLength(1);
  });

  it('rests a still ship in the small view, and animates it in the full one', async () => {
    const view = await animated({ still: true });
    expect(queued).toHaveLength(0);
    view.setExpanded(true);
    await frames(5, 34);
    expect(queued).toHaveLength(1);
  });

  it('keeps a still ship drawing while a module effect plays', async () => {
    scene.playing.mockReturnValue(true);
    await animated({ still: true });
    expect(queued).toHaveLength(1);
    scene.playing.mockReturnValue(false);
    await frames(3, 34);
    expect(queued).toHaveLength(0);
  });

  it('does not call a 75 Hz screen slow', async () => {
    await animated({});
    await frames(400, 40.02);
    expect(queued).toHaveLength(1);
  });

  it('rests the small view once it stays slow at the lowest resolution', async () => {
    await animated({});
    await frames(400, 80);
    expect(queued).toHaveLength(0);
  });
});

describe('showShip before the full scene exists', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    class Observer {
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', Observer);
    vi.stubGlobal('IntersectionObserver', Observer);
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  });
  afterEach(() => vi.unstubAllGlobals());

  const show = (
    signal = new AbortController().signal,
    more: Partial<Parameters<typeof showShip>[3]> = {}
  ) => showShip(canvas(), {} as ShipSet, 587, { signal, controls: null, compact: true, ...more });

  it('holds what is asked of the scene and applies it once the scene is built', async () => {
    const view = await show();
    expect(createScene).not.toHaveBeenCalled();
    view.setExpanded(true);
    view.setStance('defense', false);
    view.setWarp(true, false);
    view.setSiege(true, false);
    view.setPadding(4);
    view.setSun({ direction: 90, height: 10 });
    view.setDirt(0.7);
    view.setBackground(null, true, false);
    await view.capture();
    expect(scene.setLite).toHaveBeenLastCalledWith(false);
    expect(scene.setStance).toHaveBeenCalledWith('defense', false, expect.any(Number));
    expect(scene.setWarp).toHaveBeenCalledWith('warp', false, expect.any(Number));
    expect(scene.setSiege).toHaveBeenCalledWith(true, false, expect.any(Number));
    expect(scene.setSun).toHaveBeenLastCalledWith({ direction: 90, height: 10 });
    expect(scene.setDirt).toHaveBeenLastCalledWith(0.7);
    expect(ghost.setPadding).toHaveBeenLastCalledWith(4);
    expect(ghost.setBackground).toHaveBeenCalledWith(null, true, false);
  });

  it('builds no scene once aborted, and refuses a capture', async () => {
    const stopped = new AbortController();
    const view = await show(stopped.signal);
    view.setSiege(true, false);
    stopped.abort();
    await expect(view.capture()).rejects.toThrow('no longer shown');
    expect(createScene).not.toHaveBeenCalled();
  });

  const fitted = () => {
    const turret = (weapon?: string) => ({ turret: { weapon }, mounts: { slots: [0, 0] } });
    const guns = [
      turret('one'),
      { turret: { weapon: 'two' }, mounts: { slots: [1] } },
      { turret: {}, mounts: { slots: [0] } },
    ] as unknown as PlacedTurrets[];
    const arms = vi.fn(async () => ({ weapon: gun(), maps: [] }));
    const modules = async (ids: ReadonlyArray<number>) =>
      ids.map((id) => ({ id, kind: 'propulsion' as const, cycle: 0, look: null }));
    return { guns, arms, options: { turrets: async () => guns, highSlots: [486, 486], arms, modules } };
  };

  it('loads the files of a gun only once its slot is switched on', async () => {
    const { guns, arms, options } = fitted();
    const view = await show(undefined, options);
    await view.capture();
    await vi.waitFor(() => expect(scene.setTurrets).toHaveBeenCalledWith(guns));
    expect(arms).not.toHaveBeenCalled();
    expect(scene.setThrottle).not.toHaveBeenCalled();
    view.setActive({ slots: [0], modules: [440], speeds: { 0: 8600 } }, true);
    await vi.waitFor(() => expect(scene.arm).toHaveBeenCalledTimes(1));
    expect(arms.mock.calls).toEqual([['one']]);
    expect(scene.arm).toHaveBeenCalledWith(guns[0]!.turret, expect.anything());
    expect(scene.setGuns).toHaveBeenLastCalledWith(new Set([0]), { 0: 8600 });
    expect(scene.setThrottle).toHaveBeenLastCalledWith(true, true, expect.any(Number));
    expect(scene.setModules).toHaveBeenLastCalledWith([expect.objectContaining({ id: 440 })], true);
    view.setActive({}, false);
    await vi.waitFor(() =>
      expect(scene.setThrottle).toHaveBeenLastCalledWith(false, false, expect.any(Number))
    );
    expect(scene.setGuns).toHaveBeenLastCalledWith(new Set(), undefined);
  });

  it('runs what is active from the start, and nothing once aborted', async () => {
    const { options } = fitted();
    const stopped = new AbortController();
    const view = await show(stopped.signal, { ...options, active: { slots: [1] } });
    await vi.waitFor(() => expect(scene.arm).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(scene.setModules).toHaveBeenLastCalledWith([], false));
    expect(scene.setThrottle).toHaveBeenLastCalledWith(false, false, expect.any(Number));
    scene.setGuns.mockClear();
    stopped.abort();
    view.setActive({ slots: [0] }, true);
    expect(scene.setGuns).not.toHaveBeenCalled();
  });

  it('draws another body in the same context, with all that was asked for', async () => {
    const { guns, options } = fitted();
    const view = await show(undefined, options);
    await view.capture();
    view.setStance('sharpshooter', false);
    view.setWarp(true, false);
    view.setDirt(0.4);
    Object.assign(ghost, { sky: { nebula: 'sky', backdrop: { sky: 'own' }, padding: 0 } });
    Object.assign(scene, {
      setPose: vi.fn(() => 1),
      setSkin: vi.fn(() => 1),
      setOpaques: vi.fn(),
      setLayers: vi.fn(),
      setSweep: vi.fn(),
      setFill: vi.fn(),
      setEmblems: vi.fn(),
    });
    vi.mocked(createScene).mockClear();
    scene.setTurrets.mockClear();
    const files = { hull: { radius: 2, size: 1, parts: [1, 2, 3] }, normalMaps: [] } as never;
    const turrets = vi.fn(async () => guns.slice(1));
    const logos = [null, null] as never;
    const skin = { colors: {} } as never;
    await view.setBody(files, { turrets }, skin, logos, true);
    expect(renew).toHaveBeenCalledWith(new Set(['sky', 'own']));
    expect(createScene).toHaveBeenCalledTimes(1);
    expect(view.partCount).toBe(3);
    expect(turrets).toHaveBeenCalledWith([486, 486]);
    expect(scene.setTurrets).toHaveBeenCalledWith(guns.slice(1));
    expect(scene.setStance).toHaveBeenLastCalledWith('sharpshooter', false, expect.any(Number));
    expect(scene.setWarp).toHaveBeenLastCalledWith('warp', false, expect.any(Number));
    expect(scene.setDirt).toHaveBeenLastCalledWith(0.4);
    expect((scene as unknown as { setSkin: unknown }).setSkin).toHaveBeenCalledWith(skin, true, false);
    expect(closeFiles).toHaveBeenCalledWith(files);
  });

  it('closes the files of a body that comes after the ship is gone', async () => {
    const stopped = new AbortController();
    const view = await show(stopped.signal);
    stopped.abort();
    const files = {} as never;
    await view.setBody(files, {}, {} as never, [] as never, true);
    expect(closeFiles).toHaveBeenCalledWith(files);
    expect(renew).not.toHaveBeenCalled();
  });
});
