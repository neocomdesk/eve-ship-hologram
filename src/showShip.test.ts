// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showShip } from './show.ts';
import type { ShipSet } from './ships.ts';

const { scene, ghost, createScene } = vi.hoisted(() => {
  const scene = {
    skinned: false,
    foggy: false,
    draw: vi.fn(),
    shifting: vi.fn(() => false),
    setTransition: vi.fn(),
    setLite: vi.fn(),
    setStance: vi.fn(),
    setWarp: vi.fn(),
    setSiege: vi.fn(),
    setSun: vi.fn(),
    setDirt: vi.fn(),
  };
  const ghost = {
    draw: vi.fn(),
    shifting: () => false,
    setPadding: vi.fn(),
    setBackground: vi.fn(),
    setSky: vi.fn(),
  };
  return { scene, ghost, createScene: vi.fn(() => scene) };
});

vi.mock('./scene.ts', () => ({ createScene, SCENE_SHADERS: [] }));
vi.mock('./ghost.ts', () => ({ createGhost: () => ghost, GHOST_SHADERS: [] }));
vi.mock('./gl.ts', () => ({ compileAhead: () => Promise.resolve() }));
vi.mock('./load.ts', () => ({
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

  const show = (signal = new AbortController().signal) =>
    showShip(canvas(), {} as ShipSet, 587, { signal, controls: null, compact: true });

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
});
