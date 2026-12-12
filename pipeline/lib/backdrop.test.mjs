import { describe, expect, it } from 'vitest';
import { GRID_SIZE, NEBULA_SIZE, gridPixels, nebulaFaces } from '../vendor/backdrop.mjs';

describe('the backdrop readers', () => {
  it('read six faces of light, black where the blocks are empty', () => {
    const faces = nebulaFaces(Buffer.alloc(148 + 6 * NEBULA_SIZE ** 2));
    expect(faces).toHaveLength(6);
    expect(faces[5].length).toBe(NEBULA_SIZE ** 2 * 3);
    expect(faces[5].every((value) => value === 0)).toBe(true);
  });

  it('read the light byte of the grid at half size', () => {
    const first = 128 + (GRID_SIZE * 2) ** 2 * 2;
    const dds = Buffer.alloc(first + GRID_SIZE ** 2 * 2);
    dds[first] = 200;
    dds[first + 1] = 7;
    dds[first + 2] = 90;
    const grid = gridPixels(dds);
    expect(grid.length).toBe(GRID_SIZE ** 2);
    expect([...grid.subarray(0, 3)]).toEqual([200, 90, 0]);
  });
});
