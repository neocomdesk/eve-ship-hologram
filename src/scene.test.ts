import { describe, expect, it, vi } from 'vitest';
import type { Files } from './load.ts';
import type { MoveEntry } from './moves.ts';
import { createScene } from './scene.ts';
import { STANCE_CLIPS, StanceDirector, WARP_CLIPS } from './stances.ts';

function fakeGl() {
  const calls = new Map<string, ReturnType<typeof vi.fn>>();
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) => {
        if (name.toUpperCase() === name) return name.length;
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

const corners = [
  [0, 0, 0],
  [2, 0, 0],
  [0, 2, 0],
  [2, 0, 0],
  [3, 0, 0],
  [2, 1, 0],
];
const hull = {
  vertexData: Float32Array.from(corners.flatMap((corner) => [...corner, 0, 0, 1, 0, 0])),
  indices: Uint32Array.of(0, 1, 2, 3, 4, 5),
  vertices: 6,
  parts: [{ triangles: 2 }],
  origin: [0, 0, 0],
  centre: [0, 0, 0],
  size: 2,
  radius: 3,
};
const files = { hull, whole: hull, normalMaps: [], nebula: [], grid: {} } as unknown as Files;
const HALF = Math.SQRT1_2;
const arm = [2, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 0];
const moves: MoveEntry = { unit: 0.01, bones: [arm], vertices: [0, 3, 1, 3] };
const idle = { moves, spins: null, lights: [], engines: [], cones: [] };

describe('createScene setPose', () => {
  it('poses the hologram and gives how far the posed hull reaches', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    expect(scene.skinned).toBe(false);
    expect(
      scene.setPose({ moves: null, spins: null, lights: [], engines: [], cones: [] })
    ).toBeCloseTo(1.5, 6);
    expect(called('disableVertexAttribArray')).toEqual([[3]]);
    const posed = called('uniform4fv').length;
    expect(scene.setPose(idle)).toBeCloseTo(1.5, 6);
    expect(called('enableVertexAttribArray').at(-1)).toEqual([3]);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
  });

  it('reaches as far as a carried turn swings a part', () => {
    const { gl } = fakeGl();
    const small = [[2, 0, 0], [2.1, 0, 0], [2, 0.1, 0], ...corners.slice(3)];
    const tight = {
      ...hull,
      vertexData: Float32Array.from(small.flatMap((corner) => [...corner, 0, 0, 1, 0, 0])),
      centre: [4, 0, 0],
      radius: 1,
    };
    const off = { ...files, hull: tight, whole: tight } as unknown as Files;
    const carried = { ...idle, moves: { ...moves, carries: [1, 0, 0, 1, Math.PI / 2] } };
    expect(createScene(gl, off).setPose(idle)).toBeCloseTo(
      Math.hypot(2 + Math.sin(Math.PI / 3), 0.5) / 2,
      4
    );
    expect(createScene(gl, off).setPose(carried)).toBeCloseTo(1.5, 4);
  });

  it('unpacks one pose once, and puts it back in its first pose when asked again', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    const reach = scene.setPose(idle);
    const buffered = called('bufferData').length;
    const posed = called('uniform4fv').length;
    expect(scene.setPose({ ...idle })).toBe(reach);
    expect(called('bufferData')).toHaveLength(buffered);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
    scene.setPose({ ...idle, moves: { ...moves } });
    expect(called('bufferData').length).toBeGreaterThan(buffered);
  });

  it('plays a mode change on the parts the stance file names, and settles in the new mode', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    const still = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
    const stances = Object.fromEntries([
      ['bones', [1]],
      ...STANCE_CLIPS.map((clip) => [clip, [clip.includes('>') ? arm : still]]),
    ]);
    expect(scene.setStances(stances)).toBeNull();
    const reach = scene.setPose(idle);
    expect(scene.setStances(stances)).toBeCloseTo(reach, 6);
    scene.setStance('propulsion', true, 10);
    expect(scene.shifting(11)).toBe(true);
    const posed = called('uniform4fv').length;
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 11);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 12);
    expect(scene.shifting(12)).toBe(false);
    const settled = called('uniform4fv').length;
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 13);
    expect(called('uniform4fv').length - settled).toBeLessThan(settled - posed);
  });
});

describe('createScene siege and warp', () => {
  const still = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
  const clips = Object.fromEntries([
    ['bones', [1]],
    ...WARP_CLIPS.map((clip) => [clip, [clip.includes('>') ? arm : still]]),
  ]);
  const siege = { ...clips, unit: 0.01, from: [], vertices: moves.vertices };

  const posed = () => {
    const scene = createScene(fakeGl().gl, files);
    scene.setPose(idle);
    scene.setWarps(clips);
    scene.setSiegeEntry(siege);
    return scene;
  };
  const asked = (run: () => void) => {
    const spy = vi.spyOn(StanceDirector.prototype, 'request');
    run();
    const calls = spy.mock.calls.map(([kind, starts]) => [kind, starts]);
    spy.mockRestore();
    return calls;
  };

  it('keeps siege waiting for the way out of warp when asked for twice', () => {
    const scene = posed();
    scene.setWarp('warp', false, 0);
    scene.setSiege(true, true, 10);
    expect(asked(() => scene.setSiege(true, true, 11))).toEqual([['warp', 13.5]]);
  });

  it('waits for a way out of warp that is already under way', () => {
    const scene = posed();
    scene.setWarp('warp', false, 0);
    scene.setWarp('rest', true, 10);
    expect(asked(() => scene.setSiege(true, true, 11))).toEqual([['warp', 13.5]]);
  });

  it('waits to enter warp until siege, deploying or leaving, is at rest', () => {
    const deploying = posed();
    deploying.setSiege(true, true, 0);
    expect(asked(() => deploying.setWarp('warp', true, 1)).at(-1)).toEqual(['warp', 5.5]);
    const leaving = posed();
    leaving.setSiege(true, false, 0);
    leaving.setSiege(false, true, 10);
    expect(asked(() => leaving.setWarp('warp', true, 11))).toEqual([['warp', 13.5]]);
  });

  it('leaves warp for siege once the hull is posed, when both were asked for before', () => {
    const scene = createScene(fakeGl().gl, files);
    scene.setWarp('warp', false, 0);
    scene.setSiege(true, false, 0);
    scene.setWarps(clips);
    scene.setSiegeEntry(siege);
    expect(asked(() => scene.setPose(idle)).at(-1)?.[0]).toBe('rest');
  });
});

describe('createScene background', () => {
  const eye = { position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] } as Parameters<
    ReturnType<typeof createScene>['draw']
  >[0];
  const faces = [{}, {}, {}, {}, {}, {}] as ImageBitmap[];

  it('leaves out the nebula and the grid when transparent, and tells the finish pass', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    scene.draw(eye, 1);
    const opaque = called('drawArrays').length;
    scene.setBackground(null, true, false);
    scene.draw(eye, 2);
    expect(called('drawArrays').length - opaque).toBe(opaque - 2);
    expect(called('uniform1f').filter(([, value]) => value === 1).length).toBeGreaterThan(0);
  });

  it('fades between two backdrops over a third of a second, then draws the new one alone', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    scene.draw(eye, 1);
    const opaque = called('drawArrays').length;
    scene.setBackground(faces, false, true);
    expect(scene.shifting(1)).toBe(true);
    scene.draw(eye, 2);
    const started = called('drawArrays').length;
    scene.draw(eye, 2.1);
    expect(called('drawArrays').length - started).toBe(opaque + 1);
    expect(scene.shifting(2.1)).toBe(true);
    scene.draw(eye, 2.4);
    expect(scene.shifting(2.4)).toBe(false);
    const settled = called('drawArrays').length;
    scene.draw(eye, 3);
    expect(called('drawArrays').length - settled).toBe(opaque);
  });

  it('switches at once without a fade, and frees the sky it replaced', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    scene.setBackground(faces, false, false);
    expect(scene.shifting(1)).toBe(false);
    scene.setBackground(null, false, false);
    expect(called('deleteTexture')).toHaveLength(1);
  });
});
