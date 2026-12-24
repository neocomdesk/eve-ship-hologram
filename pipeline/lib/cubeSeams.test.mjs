import { describe, expect, it } from 'vitest';
import { levelSeams } from './cubeSeams.mjs';

const SIZE = 64;
const flat = (value) => Buffer.alloc(SIZE * SIZE * 3, value);
const at = (face, x, y) => face[(y * SIZE + x) * 3];

describe('levelSeams', () => {
  it('closes the step between two faces that meet at different levels', () => {
    const faces = [flat(100), flat(100), flat(100), flat(80), flat(100), flat(100)];
    const out = levelSeams(faces, SIZE);
    const middle = SIZE / 2;
    expect(Math.abs(at(out[3], middle, 0) - at(out[4], middle, SIZE - 1))).toBeLessThanOrEqual(1);
    expect(at(out[3], middle, middle)).toBe(80);
    expect(at(out[4], middle, middle)).toBe(100);
  });

  it('leaves faces that already agree alone', () => {
    const faces = Array.from({ length: 6 }, () => flat(90));
    expect(levelSeams(faces, SIZE)).toEqual(faces);
  });
});
