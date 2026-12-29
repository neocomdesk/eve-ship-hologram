import { describe, expect, it, vi } from 'vitest';
import { createEffectLayer } from './effectLayer.ts';
import type { EffectLayer, EffectSet } from './effects.ts';

function fakeGl() {
  const calls: [string, unknown[]][] = [];
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) =>
        name.toUpperCase() === name
          ? name.length
          : vi.fn((...args: unknown[]) => {
              calls.push([name, args]);
              return {};
            }),
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, calls };
}

const vertex = (x: number) => [x, 0, 0, 0, 1, 0, 0.5, 0.5];
const image = {} as ImageBitmap;
const layer: EffectLayer<ImageBitmap> = {
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  twoSided: 0,
  clamp: 1,
  maps: [image, image, image],
  frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  color: [1, 1, 1],
  fresnel: [0, 1, 0],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
const glass = {
  maps: [image, image],
  diffuse: Array<number>(12).fill(1),
  fresnel: Array<number>(12).fill(1),
  gloss: [1, 1, 1, 1],
  glow: [0, 0, 0],
};
const set: EffectSet<ImageBitmap> = {
  meshes: [{ vertices: [0, 1, 2].flatMap(vertex), indices: [0, 1, 2] }],
  layers: [layer, { ...layer, clamp: 0, glass }],
  flares: [],
  group: 'primary',
};

describe('createEffectLayer', () => {
  it('lifts only the layers that ask for it, whatever way they are drawn', () => {
    const { gl, calls } = fakeGl();
    const effects = createEffectLayer(gl, () => ({}));
    effects.set([{ ...set, layers: [{ ...layer, lifted: 1 }, { ...layer, glass }] }]);
    calls.length = 0;
    effects.draw(() => {}, 0, 1);
    let lifted = false;
    const drawn: boolean[] = [];
    for (const [name, args] of calls) {
      if (args[0] === gl.POLYGON_OFFSET_FILL) lifted = name === 'enable';
      if (name === 'drawElements') drawn.push(lifted);
    }
    expect(drawn).toEqual([true, false, false]);
  });

  it('draws glass without the clamp an earlier layer put on its paint map', () => {
    const { gl, calls } = fakeGl();
    const effects = createEffectLayer(gl, () => ({}));
    effects.set([set]);
    calls.length = 0;
    effects.draw(() => {}, 0, 1);
    let sampler: unknown = null;
    const sampled: unknown[] = [];
    for (const [name, args] of calls) {
      if (name === 'bindSampler') sampler = args[1];
      if (name === 'drawElements') sampled.push(sampler);
    }
    expect(sampled).toHaveLength(3);
    expect(sampled.slice(1)).toEqual([null, null]);
  });
});
