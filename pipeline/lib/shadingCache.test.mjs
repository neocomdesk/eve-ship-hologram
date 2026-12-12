import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedShading } from './shadingCache.mjs';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'shading-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const hull = ({ x = 0, index = 2, offset = 0 } = {}) => {
  const floats = new Float32Array(offset + 3);
  floats.set([x, 1, 2], offset);
  return {
    vertexData: floats.subarray(offset),
    indices: Uint32Array.of(0, 1, index),
    vertices: 3,
  };
};
const shade = () => vi.fn(() => Uint8Array.of(10, 20, 30));

describe('cachedShading', () => {
  it('shades a mesh once and then reads it back', async () => {
    const first = shade();
    await cachedShading(dir, hull(), 0.5, first);
    const again = shade();
    expect(await cachedShading(dir, hull({ offset: 4 }), 0.5, again)).toEqual(
      Uint8Array.of(10, 20, 30)
    );
    expect(first).toHaveBeenCalledOnce();
    expect(again).not.toHaveBeenCalled();
  });

  it.each([
    ['a vertex', hull({ x: 1 }), 0.5],
    ['a triangle', hull({ index: 1 }), 0.5],
    ['the bias', hull(), 0.25],
  ])('shades again when %s changes', async (_, changed, bias) => {
    await cachedShading(dir, hull(), 0.5, shade());
    const next = shade();
    await cachedShading(dir, changed, bias, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('shades again when the kept file is cut short', async () => {
    await cachedShading(dir, hull(), 0.5, shade());
    writeFileSync(join(dir, readdirSync(dir)[0]), 'x');
    const next = shade();
    expect(await cachedShading(dir, hull(), 0.5, next)).toEqual(Uint8Array.of(10, 20, 30));
    expect(next).toHaveBeenCalledOnce();
  });

  it('keeps nothing when the shading fails', async () => {
    const fail = () => {
      throw new Error('too deep');
    };
    await expect(cachedShading(dir, hull(), 0.5, fail)).rejects.toThrow('too deep');
    expect(readdirSync(dir)).toEqual([]);
  });
});
