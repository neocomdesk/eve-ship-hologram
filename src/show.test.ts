import { describe, expect, it, vi } from 'vitest';
import { canvasSize, poseBeforeSkin, skipsFrame } from './show.ts';
import type { IdlePose } from './skin.ts';

const idle: IdlePose = { moves: null, spins: null, lights: [], engines: [], cones: [] };

function fake(skinned = false) {
  const scene = { skinned, setPose: vi.fn(() => 1.5) };
  return { scene, posed: vi.fn() };
}

describe('poseBeforeSkin', () => {
  it('poses the hologram and hands on how far it reaches', async () => {
    const { scene, posed } = fake();
    await poseBeforeSkin(Promise.resolve(idle), new AbortController().signal, scene, posed);
    expect(scene.setPose).toHaveBeenCalledWith(idle);
    expect(posed).toHaveBeenCalledWith(1.5);
  });

  it('leaves a ship alone that has its skin already', async () => {
    const { scene, posed } = fake(true);
    await poseBeforeSkin(Promise.resolve(idle), new AbortController().signal, scene, posed);
    expect(scene.setPose).not.toHaveBeenCalled();
    expect(posed).not.toHaveBeenCalled();
  });

  it('leaves a ship alone whose skin arrives while the pose loads', async () => {
    const { scene, posed } = fake();
    const arrivals: ((idle: IdlePose) => void)[] = [];
    const loading = new Promise<IdlePose>((resolve) => arrivals.push(resolve));
    const waiting = poseBeforeSkin(loading, new AbortController().signal, scene, posed);
    scene.skinned = true;
    arrivals[0]!(idle);
    await waiting;
    expect(scene.setPose).not.toHaveBeenCalled();
  });

  it('does nothing once the ship is torn down, or for a type with no pose', async () => {
    const { scene, posed } = fake();
    const stopped = new AbortController();
    stopped.abort();
    await poseBeforeSkin(Promise.resolve(idle), stopped.signal, scene, posed);
    await poseBeforeSkin(Promise.resolve(null), new AbortController().signal, scene, posed);
    expect(scene.setPose).not.toHaveBeenCalled();
  });

  it('keeps the bind pose when the pose cannot be loaded', async () => {
    const { scene, posed } = fake();
    await expect(
      poseBeforeSkin(
        Promise.reject(new Error('offline')),
        new AbortController().signal,
        scene,
        posed
      )
    ).resolves.toBeUndefined();
    expect(posed).not.toHaveBeenCalled();
  });
});

describe('canvasSize', () => {
  it('supersamples a small square twice over', () => {
    expect(canvasSize(300, 300)).toEqual([600, 600]);
  });

  it('keeps the shape of a tall phone screen', () => {
    expect(canvasSize(390, 844)).toEqual([780, 1688]);
  });

  it('caps the pixels of a wide desktop screen without changing its shape', () => {
    const [width, height] = canvasSize(1440, 900);
    expect(width * height).toBeLessThanOrEqual(2048 * 1280);
    expect(width / height).toBeCloseTo(1440 / 900, 2);
  });

  it('caps the long side of a narrow strip', () => {
    expect(canvasSize(4000, 100)[0]).toBe(2048);
  });
});

describe('the small view', () => {
  it('draws fewer pixels than the full view', () => {
    expect(canvasSize(300, 300, 1.5)).toEqual([450, 450]);
  });

  it('holds back a frame that comes too soon after the last, at 30 frames a second', () => {
    expect(skipsFrame(true, false, 16.7, 0)).toBe(true);
    expect(skipsFrame(true, false, 33.4, 0)).toBe(false);
  });

  it('never holds back the full view, or a view that is moving or filling', () => {
    expect(skipsFrame(false, false, 16.7, 0)).toBe(false);
    expect(skipsFrame(true, true, 16.7, 0)).toBe(false);
  });
});
