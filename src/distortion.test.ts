import { describe, expect, it, vi } from 'vitest';
import { packDistortion, readDistortion, type Distortion } from './distortion.ts';
import { createDistortionLayer } from './distortionLayer.ts';
import { readEffectDraws, texturesOf } from './effects.ts';

const layer = {
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  maps: ['n.webp', 'm.webp'],
  frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  factors: [8, 0, 1, 1.5],
  fresnel: [1, 1, 0],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: [1, 2, 3, 4, 5, 6, 7, 8],
};
const meshes = [{ vertices: Array<number>(42).fill(0), indices: [0, 1, 2] }];
const distortion = { meshes, layers: [layer] };
const image = {} as ImageBitmap;
const loaded: Distortion<ImageBitmap> = { meshes, layers: [{ ...layer, maps: [image, image] }] };

describe('distortion', () => {
  it('is read beside the other draws of a set, and left alone when malformed', () => {
    const entry = { meshes: [], layers: [], flares: [], distortion };
    expect(texturesOf(readEffectDraws(entry)!)).toEqual(['n.webp', 'm.webp']);
    expect(readDistortion({ meshes, layers: [{ ...layer, factors: [8] }] })).toBeNull();
    expect(readEffectDraws({ ...entry, distortion: 1 })?.distortion).toBeUndefined();
  });

  it('keeps each map its own scroll speed and phase', () => {
    const [packed] = packDistortion([loaded]).layers;
    expect([...packed!.rates]).toEqual([1, 2, 5, 6]);
    expect([...packed!.rests]).toEqual([3, 4, 7, 8]);
  });

  it('adds each layer and then takes away its other half, as the two passes do', () => {
    const calls: [string, unknown[]][] = [];
    const gl = new Proxy(
      { drawingBufferWidth: 4, drawingBufferHeight: 4 } as Record<string, unknown>,
      {
        get: (size, name: string) => {
          if (name in size) return size[name];
          if (name.toUpperCase() === name) return name;
          return vi.fn((...args: unknown[]) => {
            calls.push([name, args]);
            return {};
          });
        },
      }
    ) as unknown as WebGL2RenderingContext;
    const bends = createDistortionLayer(gl);
    expect(bends.gather(() => {}, 0, 1)).toBe(false);
    bends.set([loaded]);
    calls.length = 0;
    expect(bends.gather(() => {}, 0, 1)).toBe(true);
    const passes = calls.filter(([name]) => name === 'blendEquation').map(([, [mode]]) => mode);
    expect(passes).toEqual(['FUNC_ADD', 'FUNC_REVERSE_SUBTRACT', 'FUNC_ADD']);
    expect(calls.filter(([name]) => name === 'drawElements')).toHaveLength(2);
  });
});
