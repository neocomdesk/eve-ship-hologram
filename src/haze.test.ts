import { describe, expect, it } from 'vitest';
import { HAZE_FLOATS, packHaze } from './haze.ts';

describe('packHaze', () => {
  it('takes each item colour from its tint slot', () => {
    const item = [1, 2, 3, 0, 0, 0, 1, 4, 5, 6, 7, 8, 9, 1, 1, 2];
    const data = packHaze(
      [item],
      [
        [0, 0, 0],
        [0.5, 0.25, 1],
      ]
    );
    expect(data).toHaveLength(HAZE_FLOATS);
    expect([...data]).toEqual([1, 2, 3, 7, 0, 0, 0, 1, 4, 5, 6, 8, 0.5, 0.25, 1, 9, 1, 2, 0, 0]);
  });
});
