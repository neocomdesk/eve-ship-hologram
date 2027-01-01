import { describe, expect, it } from 'vitest';
import { Camera } from './camera.ts';

const distance = (camera: Camera) => Math.hypot(...camera.eye.position);

describe('Camera', () => {
  it('rests at a distance set by the reach of the hull', () => {
    expect(distance(new Camera(2, false)) / distance(new Camera(1, false))).toBeCloseTo(2, 6);
  });

  it('glides out to a wider reach, keeping the zoom the viewer chose', () => {
    const camera = new Camera(1, false);
    camera.zoom(0.8);
    camera.move(1e7);
    const lens = camera.eye.lens;
    const before = distance(camera);
    camera.refit(1.1);
    expect(distance(camera)).toBeCloseTo(before, 6);
    expect(camera.move(16)).toBe(true);
    camera.move(1e7);
    expect(distance(camera) / before).toBeCloseTo(1.1, 4);
    expect(camera.eye.lens).toBe(lens);
  });

  it('turns more slowly the further it is zoomed in', () => {
    const camera = new Camera(1, false);
    const yaw = () => Math.atan2(camera.eye.position[0]!, camera.eye.position[2]!);
    const start = yaw();
    camera.zoom(1e-9);
    camera.rotate(0.6, 0);
    camera.move(1e7);
    expect(yaw() - start).toBeCloseTo(0.1, 4);
  });

  it('zooms through the lens, leaving the eye outside the hull', () => {
    const camera = new Camera(1, false);
    const rest = distance(camera);
    camera.zoom(1e-9);
    camera.move(1e7);
    expect(distance(camera)).toBeCloseTo(rest, 6);
    expect(camera.eye.lens).toBeCloseTo(6, 4);
    expect(distance(camera)).toBeGreaterThan(1);
  });

  it('does not move for the reach it already has', () => {
    const camera = new Camera(1, false);
    camera.refit(1);
    expect(camera.move(16)).toBe(false);
  });
});
