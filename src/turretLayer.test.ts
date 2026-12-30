import { expect, it } from 'vitest';
import type { Program } from './gl.ts';
import { createTurretLayer } from './turretLayer.ts';
import type { PlacedTurrets } from './turretLoad.ts';

const TRIANGLE = 3;

it('gives the parts of a firing gun as floats, one for each vertex, as its attribute reads them', () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) =>
      name.toUpperCase() === name
        ? name
        : (...args: unknown[]) => {
            calls.push({ name, args });
            return {};
          },
  }) as unknown as WebGL2RenderingContext;
  const program = { program: {}, uniform: () => ({}) } as unknown as Program;
  const mesh = { vertexData: new Float32Array(24), indices: Uint32Array.of(0, 1, 2), vertices: TRIANGLE };
  const turret = { mesh, maps: [{ close() {} }, null, null], clip: 0, pose: null };
  const mounts = { data: new Float32Array(26), count: 1, mirrored: 0, slots: [0] };
  const layer = createTurretLayer(gl, program, program);
  const placed = { turret, mounts } as unknown as PlacedTurrets;
  layer.set([placed]);
  calls.length = 0;
  layer.arm(placed.turret, Uint8Array.of(1, 2, 3));
  const [sent] = calls.filter(({ name }) => name === 'bufferData');
  expect(sent!.args[1]).toEqual(Float32Array.of(1, 2, 3));
});

it('frees the models no longer placed when asked, so parts loaded anew with each skin do not pile up', () => {
  const live = { Texture: new Set<unknown>(), Buffer: new Set<unknown>(), VertexArray: new Set<unknown>() };
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) => {
      if (name.toUpperCase() === name) return name;
      const [, act, kind] = /^(create|delete)(Texture|Buffer|VertexArray)$/.exec(name) ?? [];
      const held = live[kind as keyof typeof live];
      if (act === 'delete') return (one: unknown) => held.delete(one);
      return () => {
        const made = {};
        if (act) held.add(made);
        return made;
      };
    },
  }) as unknown as WebGL2RenderingContext;
  const program = { program: {}, uniform: () => ({}) } as unknown as Program;
  const placed = () => {
    const mesh = { vertexData: new Float32Array(24), indices: Uint32Array.of(0, 1, 2), vertices: TRIANGLE };
    const map = () => ({ close() {} });
    const turret = { mesh, maps: [map(), map(), map()], clip: 0, pose: null };
    const mounts = { data: new Float32Array(26), count: 1, mirrored: 0, slots: [0] };
    return { turret, mounts } as unknown as PlacedTurrets;
  };
  const counts = () => Object.values(live).map((held) => held.size);
  const layer = createTurretLayer(gl, program, program);
  const bare = counts();
  layer.set([placed()]);
  layer.dropUnplaced();
  const one = counts();
  for (let i = 0; i < 3; i++) {
    layer.set([placed()]);
    layer.dropUnplaced();
  }
  expect(counts()).toEqual(one);
  layer.set([]);
  layer.dropUnplaced();
  expect(counts()).toEqual(bare);
});
