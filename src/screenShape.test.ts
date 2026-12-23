import { describe, expect, it } from 'vitest';
import { screenShape } from './screenShape.ts';

describe('screenShape', () => {
  it('fits the hull to the short side of the canvas', () => {
    expect(screenShape(800, 400, 0)).toEqual([0.5, 1]);
  });

  it('shrinks the fit by the padding and keeps it within 0 to 0.9', () => {
    expect(screenShape(800, 400, 0.25)).toEqual([0.375, 0.75]);
    expect(screenShape(400, 400, -1)).toEqual([1, 1]);
    expect(screenShape(400, 400, 5)[0]).toBeCloseTo(0.1);
  });
});
