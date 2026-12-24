import { describe, expect, test } from 'vitest';
import { heightSpan, type Hull } from './hull.ts';

const hull = (heights: number[]) =>
  ({
    centre: [0, 10, 0],
    size: 20,
    vertexData: Float32Array.from(heights.flatMap((y) => [0, y, 0, 0, 0, 1, 0, 0])),
  }) as unknown as Hull;

describe('heightSpan', () => {
  test('measures the hull from its lowest to its highest vertex', () => {
    expect(heightSpan(hull([20, 0, 10]))).toEqual([-0.5, 0.5]);
  });

  test('keeps a usable span for a hull with no height', () => {
    expect(heightSpan(hull([10, 10]))).toEqual([-1, 1]);
  });
});
