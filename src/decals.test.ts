import { describe, expect, it } from 'vitest';
import { DECAL_COLUMN, MAX_DECALS, packDecalBoxes } from './decals.ts';

const item = (n: number) => ({
  rows: Array.from({ length: 12 }, (_, i) => n + i),
  axis: [n, 2, 3],
});

describe('packDecalBoxes', () => {
  it('lays out three rows a box, then one padded axis a box, as the shader block reads them', () => {
    const packed = packDecalBoxes([item(100), item(200)]);
    expect(packed).toHaveLength(MAX_DECALS * 16);
    expect([...packed.slice(12, 24)]).toEqual(item(200).rows);
    expect([...packed.slice(MAX_DECALS * 12 + 4, MAX_DECALS * 12 + 8)]).toEqual([200, 2, 3, 0]);
  });

  it('puts the repeats round a cylindrical decal after its axis', () => {
    const packed = packDecalBoxes([item(100), item(200)], [0, 6]);
    expect([...packed.slice(MAX_DECALS * 12, MAX_DECALS * 12 + 8)]).toEqual([100, 2, 3, 0, 200, 2, 3, 6]);
  });

  it('wraps the atlas after a column the converter and the shader agree on', () => {
    expect(DECAL_COLUMN).toBe(16);
  });
});
