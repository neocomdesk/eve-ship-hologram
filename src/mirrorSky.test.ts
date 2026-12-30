import { describe, expect, it, vi } from 'vitest';
import { createMirrorSky, MIRROR_LEVELS, mirrorLobe, mixShaders } from './mirrorSky.ts';

const DRAWS_A_LEVEL = 6;

function fakeGl() {
  const calls = new Map<string, ReturnType<typeof vi.fn>>();
  let made = 0;
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) => {
        if (name.toUpperCase() === name) return name;
        if (!calls.has(name))
          calls.set(
            name,
            vi.fn((...given: unknown[]) => (name === 'getUniformLocation' ? given[1] : { made: ++made }))
          );
        return calls.get(name);
      },
    }
  ) as unknown as WebGL2RenderingContext;
  const called = (name: string) => calls.get(name)?.mock.calls ?? [];
  return {
    gl,
    called,
    shares: () => called('uniform1f').flatMap(([name, value]) => (name === 'share' ? [value] : [])),
  };
}

describe('mirrorLobe', () => {
  it('widens with the level as the client reads its own levels back', () => {
    for (const roughness of [0.25, 0.5, 0.8]) {
      const alpha = roughness ** 2;
      const level = MIRROR_LEVELS * (1 - Math.log2(2 / alpha ** 4 - 1) / 28);
      expect(mirrorLobe(level)).toBeCloseTo(alpha, 6);
    }
    expect(mirrorLobe(MIRROR_LEVELS)).toBe(1);
  });
});

describe('mixShaders', () => {
  it('dims a sky brighter than the fitting nebula and never brightens one', () => {
    const [vertex, fragment] = mixShaders;
    expect(vertex).toContain('exposure = min(1.0, 0.131 / max(brightest, 1e-4));');
    expect(fragment).toContain('.rgb * exposure, share)');
  });
});

describe('createMirrorSky', () => {
  it('filters its first sky and shows it at once, then does nothing for it', () => {
    const { gl, called, shares } = fakeGl();
    const mirror = createMirrorSky(gl);
    const sky = {} as WebGLTexture;
    mirror.follow(sky, 0);
    expect(shares()).toEqual([1]);
    const draws = called('drawArrays').length;
    expect(draws).toBe(DRAWS_A_LEVEL * (2 + MIRROR_LEVELS + MIRROR_LEVELS + 1));
    mirror.follow(sky, 1);
    expect(called('drawArrays')).toHaveLength(draws);
  });

  it('fades to the next sky by the shares that add up to the fade', () => {
    const { gl, called, shares } = fakeGl();
    const mirror = createMirrorSky(gl);
    mirror.follow({} as WebGLTexture, 1);
    const next = {} as WebGLTexture;
    for (const mix of [0, 0.25, 0.625, 1]) mirror.follow(next, mix);
    expect(shares()).toEqual([1, 0.25, 0.5, 1]);
    const draws = called('drawArrays').length;
    mirror.follow(next, 1);
    expect(called('drawArrays')).toHaveLength(draws);
  });

  it('keeps nothing but the shown sky', () => {
    const { gl, called } = fakeGl();
    const mirror = createMirrorSky(gl);
    for (let i = 0; i < 3; i++) mirror.follow({} as WebGLTexture, 1);
    expect(called('createTexture')).toHaveLength(1 + 3 * 2);
    expect(called('deleteTexture')).toHaveLength(3 * 2);
  });

  it('leaves the additive blending the frame draws with', () => {
    const { gl, called } = fakeGl();
    createMirrorSky(gl).follow({} as WebGLTexture, 1);
    expect(called('blendFunc').at(-1)).toEqual(['ONE', 'ONE']);
    expect(called('bindFramebuffer').at(-1)).toEqual(['FRAMEBUFFER', null]);
  });
});
