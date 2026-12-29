import { describe, expect, it, vi } from 'vitest';
import { createEmitterLayer } from './emitterLayer.ts';
import type { Emitter } from './emitters.ts';

function fakeGl() {
  const calls: string[] = [];
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) =>
        name.toUpperCase() === name
          ? name.length
          : vi.fn(() => {
              calls.push(name);
              return {};
            }),
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, calls };
}

const image = {} as ImageBitmap;
const emitter = { kind: 'sprite', maps: [image], factors: [0, 0, 0, 1] };

describe('createEmitterLayer', () => {
  it('leaves the drawing state alone while it waits for its event', () => {
    const { gl, calls } = fakeGl();
    const layer = createEmitterLayer(gl, true);
    layer.set({ centre: [0, 0, 0], size: 1, emitters: [emitter as unknown as Emitter<ImageBitmap>] });
    calls.length = 0;
    layer.draw(() => {}, 1, 1);
    expect(calls).toEqual([]);
  });
});
