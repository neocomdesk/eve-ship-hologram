import { describe, expect, it, vi } from 'vitest';
import { compileAhead, createProgram } from './gl.ts';

const shaders = ['vertex', 'fragment'] as const;

function fakeGl(extension: object | null, completes = () => true) {
  const linkProgram = vi.fn();
  const gl = {
    LINK_STATUS: 1,
    createProgram: () => ({}),
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    attachShader: () => {},
    linkProgram,
    isContextLost: () => false,
    getExtension: () => extension,
    getProgramParameter: (_: unknown, name: number) => (name === 2 ? completes() : true),
    getUniformLocation: () => null,
  } as unknown as WebGL2RenderingContext;
  return { gl, linkProgram };
}

describe('compileAhead', () => {
  it('leaves createProgram nothing to compile', async () => {
    const { gl, linkProgram } = fakeGl(null);
    await compileAhead(gl, [shaders], new AbortController().signal);
    createProgram(gl, shaders);
    createProgram(gl, shaders);
    expect(linkProgram).toHaveBeenCalledTimes(1);
  });

  it('waits for the driver to finish compiling in parallel', async () => {
    let asked = 0;
    const { gl } = fakeGl({ COMPLETION_STATUS_KHR: 2 }, () => ++asked === 3);
    await compileAhead(gl, [shaders], new AbortController().signal);
    expect(asked).toBe(3);
  });

  it('gives up once the context is lost', async () => {
    const { gl } = fakeGl({ COMPLETION_STATUS_KHR: 2 }, () => false);
    Object.assign(gl, { isContextLost: () => true });
    await expect(
      compileAhead(gl, [shaders], new AbortController().signal)
    ).resolves.toBeUndefined();
  });

  it('gives up once aborted', async () => {
    const stopped = new AbortController();
    stopped.abort();
    const { gl, linkProgram } = fakeGl({ COMPLETION_STATUS_KHR: 2 }, () => false);
    await compileAhead(gl, [shaders], stopped.signal);
    createProgram(gl, shaders);
    expect(linkProgram).toHaveBeenCalledTimes(1);
  });

  it('builds a program once for calls that overlap, and each waits for it', async () => {
    let done = false;
    const { gl, linkProgram } = fakeGl({ COMPLETION_STATUS_KHR: 2 }, () => done);
    const { signal } = new AbortController();
    let waited = 0;
    const calls = [1, 2].map(() => compileAhead(gl, [shaders], signal).then(() => (waited += 1)));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(waited).toBe(0);
    done = true;
    await Promise.all(calls);
    createProgram(gl, shaders);
    expect(linkProgram).toHaveBeenCalledTimes(1);
  });

  it('finishes a program under way when one is needed at once', async () => {
    const { gl, linkProgram } = fakeGl({ COMPLETION_STATUS_KHR: 2 });
    const ahead = compileAhead(gl, [shaders], new AbortController().signal);
    const made = createProgram(gl, shaders);
    await ahead;
    expect(createProgram(gl, shaders)).toBe(made);
    expect(linkProgram).toHaveBeenCalledTimes(1);
  });
});
