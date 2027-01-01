import { describe, expect, it } from 'vitest';
import { createQuality } from './quality.ts';

describe('createQuality', () => {
  it('steps the resolution down and then gives up', () => {
    const quality = createQuality();
    expect(quality.supersample(2)).toBe(2);
    expect(quality.lower(2)).toBe(true);
    expect(quality.supersample(2)).toBe(1.5);
    expect(quality.lower(1.5)).toBe(true);
    expect(quality.supersample(2)).toBe(1);
    expect(quality.lower(1)).toBe(false);
  });

  it('skips a step that would change nothing for the small view', () => {
    const quality = createQuality();
    expect(quality.lower(1.5)).toBe(true);
    expect(quality.supersample(1.5)).toBe(1);
  });
});
