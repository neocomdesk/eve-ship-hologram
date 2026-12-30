import { expect, it, vi } from 'vitest';
import { createProgram, keptBy } from './gl.ts';
import { trackResources } from './renew.ts';

function context() {
  let next = 0;
  const calls: [string, unknown[]][] = [];
  const answers: Record<string, (...given: unknown[]) => unknown> = {
    getProgramParameter: (_, what) => (what === 'ACTIVE_UNIFORMS' ? 3 : true),
    getActiveUniform: (_, i) =>
      [
        { name: 'size', type: 'FLOAT', size: 1 },
        { name: 'boxes[0]', type: 'FLOAT_VEC4', size: 2 },
        { name: 'map', type: 'SAMPLER_2D', size: 1 },
      ][i as number],
    getUniformLocation: (_, name) => name,
    getParameter: () => 2,
  };
  const own: Record<string, unknown> = {};
  const gl = new Proxy(own, {
    get(target, name: string) {
      if (name in target) return target[name];
      if (/^[A-Z]/.test(name)) return name;
      return (...given: unknown[]) => {
        calls.push([name, given]);
        if (name.startsWith('create')) return { made: name, id: next++ };
        return answers[name]?.(...given);
      };
    },
  }) as unknown as WebGL2RenderingContext;
  const called = (name: string) => calls.filter(([one]) => one === name).map(([, given]) => given);
  return { gl, called, forget: () => void calls.splice(0) };
}

it('frees what was made and not yet deleted, but the resources it is told to keep', () => {
  const { gl, called } = context();
  const renew = trackResources(gl);
  const [kept, dropped, gone] = [gl.createTexture(), gl.createTexture(), gl.createTexture()];
  const buffer = gl.createBuffer();
  gl.deleteTexture(gone);
  renew(new Set([kept]));
  expect(called('deleteTexture')).toEqual([[gone], [dropped]]);
  expect(called('deleteBuffer')).toEqual([[buffer]]);
  renew(new Set());
  expect(called('deleteTexture')).toEqual([[gone], [dropped], [kept]]);
});

it('keeps the compiled programs and sets their uniforms back to nothing', () => {
  const { gl, called, forget } = context();
  const renew = trackResources(gl);
  const shaders = ['vertex', 'fragment'] as const;
  const program = createProgram(gl, shaders);
  forget();
  renew(new Set());
  expect(called('uniform1fv')).toEqual([['size', new Float32Array(1)]]);
  expect(called('uniform4fv')).toEqual([['boxes[0]', new Float32Array(8)]]);
  expect(called('uniform1iv')).toEqual([['map', new Int32Array(1)]]);
  expect(createProgram(gl, shaders)).toBe(program);
});

it('makes again what a context keeps for all its layers', () => {
  const { gl } = context();
  const renew = trackResources(gl);
  const make = vi.fn(() => ({}));
  expect(keptBy(gl, make)).toBe(keptBy(gl, make));
  renew(new Set());
  keptBy(gl, make);
  expect(make).toHaveBeenCalledTimes(2);
});
