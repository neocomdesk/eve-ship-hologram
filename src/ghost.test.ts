import { describe, expect, it, vi } from 'vitest';
import { createGhost } from './ghost.ts';
import type { Files } from './load.ts';

function fakeGl() {
  const calls = new Map<string, ReturnType<typeof vi.fn>>();
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) => {
        if (name.toUpperCase() === name) return name.length;
        if (name.startsWith('drawingBuffer')) return 100;
        if (!calls.has(name))
          calls.set(
            name,
            vi.fn(() => ({}))
          );
        return calls.get(name);
      },
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, called: (name: string) => calls.get(name)?.mock.calls ?? [] };
}

const hull = {
  vertexData: new Float32Array(24),
  indices: Uint32Array.of(0, 1, 2),
  vertices: 3,
  parts: [{ triangles: 1 }],
  origin: [0, 0, 0],
  centre: [0, 0, 0],
  size: 2,
  radius: 3,
};
const files = { hull, whole: hull, normalMaps: [], grid: {} } as unknown as Files;
const eye = { position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1], lens: 1 };
const faces = [{}, {}, {}, {}, {}, {}] as ImageBitmap[];

function shown() {
  const { gl, called } = fakeGl();
  const ghost = createGhost(gl, files, false);
  const draws = (seconds: number) => {
    const before = called('drawArrays').length;
    ghost.draw(eye, seconds);
    return called('drawArrays').length - before;
  };
  return { ghost, draws, called };
}

describe('createGhost', () => {
  it('draws the hull without the nebula and the grid until the nebula has arrived, then fades them in', () => {
    const { ghost, draws } = shown();
    expect(draws(1)).toBe(1);
    ghost.setSky(faces);
    expect(ghost.shifting()).toBe(true);
    draws(2);
    expect(draws(2.1)).toBe(3);
    draws(2.4);
    expect(ghost.shifting()).toBe(false);
    expect(draws(3)).toBe(3);
  });

  it('keeps a transparent backdrop transparent when the nebula arrives', () => {
    const { ghost, draws } = shown();
    ghost.setBackground(null, true, false);
    ghost.setSky(faces);
    expect(ghost.shifting()).toBe(false);
    expect(draws(1)).toBe(1);
  });

  it('tells the finish pass when the backdrop is transparent', () => {
    const { ghost, draws, called } = shown();
    ghost.setBackground(null, true, false);
    draws(1);
    expect(called('uniform1f').at(-1)?.[1]).toBe(1);
  });

  it('fades between two backdrops over a third of a second, then draws the new one alone', () => {
    const { ghost, draws } = shown();
    ghost.setBackground(null, true, false);
    ghost.setSky(faces);
    ghost.setBackground(faces, false, true);
    expect(ghost.shifting()).toBe(true);
    draws(2);
    expect(draws(2.1)).toBe(3);
    draws(2.4);
    expect(ghost.shifting()).toBe(false);
  });

  it('mirrors the chosen background, or the nebula when that has no sky of its own', () => {
    const { ghost, called } = shown();
    expect(ghost.mirrored(0).sky).toBeNull();
    ghost.setBackground(faces, true, false);
    const studio = ghost.mirrored(0).sky;
    expect(studio).not.toBeNull();
    ghost.setSky(faces);
    expect(ghost.mirrored(0).sky).toBe(studio);
    ghost.setBackground(null, true, false);
    expect(ghost.mirrored(0)).toEqual({ sky: expect.anything(), mix: 1 });
    expect(called('drawArrays')).toHaveLength(0);
  });

  it('fades the mirrored sky with the backdrop, and has it whole on the last frame of the fade', () => {
    const { ghost } = shown();
    ghost.setSky(faces);
    ghost.setBackground(faces, false, true);
    expect(ghost.mirrored(1).mix).toBe(0);
    expect(ghost.mirrored(1.175).mix).toBeCloseTo(0.5, 6);
    expect(ghost.mirrored(1.4).mix).toBe(1);
  });

  it('switches at once without a fade, and frees the sky it replaced', () => {
    const { ghost, called } = shown();
    ghost.setBackground(faces, false, false);
    expect(ghost.shifting()).toBe(false);
    ghost.setBackground(null, false, false);
    expect(called('deleteTexture')).toHaveLength(1);
  });
});

describe('createGhost zoom', () => {
  it('magnifies the ship through the lens and leaves the nebula as it was', () => {
    const { ghost, called } = shown();
    ghost.setSky(faces);
    ghost.draw(eye, 1);
    ghost.draw(eye, 2);
    const shape = () => called('uniform2f').map(([, across]) => across);
    const before = shape().length;
    ghost.select({ ...eye, lens: 2 })(ghost.hull);
    expect(shape().at(-1)).toBe(2);
    ghost.draw({ ...eye, lens: 2 }, 3);
    expect(shape().slice(before + 1)).toContain(1);
  });
});
