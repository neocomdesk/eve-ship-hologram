import { describe, expect, it } from 'vitest';
import { DIRT, dirtLevel } from './dirt.ts';

describe('dirtLevel', () => {
  it("is the engine's own default until told otherwise", () => {
    expect(DIRT).toEqual({ cleanest: -2, usual: 0, dirtiest: 0.7 });
    expect(dirtLevel(null)).toBe(0);
    expect(dirtLevel(NaN)).toBe(0);
  });

  it('keeps to the levels the client gives a ship', () => {
    expect(dirtLevel(-1.5)).toBe(-1.5);
    expect(dirtLevel(0.4)).toBe(0.4);
    expect(dirtLevel(-9)).toBe(-2);
    expect(dirtLevel(1)).toBe(0.7);
  });
});
