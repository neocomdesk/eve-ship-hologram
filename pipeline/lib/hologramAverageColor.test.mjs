import { describe, expect, it } from 'vitest';
import { averageColor, rowLevels } from './hologramAverageColor.mjs';

function dds(fourCC, width, height, levels, data) {
  const header = Buffer.alloc(128);
  header.write('DDS ', 0);
  header.writeUInt32LE(height, 12);
  header.writeUInt32LE(width, 16);
  header.writeUInt32LE(levels, 28);
  header.write(fourCC, 84);
  return Buffer.concat([header, Buffer.from(data)]);
}

const block = (color) => [color & 255, color >> 8, 0, 0, 0, 0, 0, 0];

describe('averageColor', () => {
  it('averages the smallest mip only', () => {
    const file = dds('DXT1', 8, 4, 2, [...block(0x07e0), ...block(0x07e0), ...block(0xf800)]);
    expect(averageColor(file)).toEqual([1, 0, 0, 1]);
  });

  it('is nothing for a format the engine does not read', () => {
    expect(averageColor(dds('ATI2', 4, 4, 1, new Array(16).fill(255)))).toEqual([0, 0, 0, 0]);
    expect(averageColor(Buffer.from('not a texture'))).toEqual([0, 0, 0, 0]);
  });
});

describe('rowLevels', () => {
  it('is how bright each row is, from the largest mip', () => {
    const half = [0xff, 0xff, 0, 0, 0, 0, 0x55, 0x55];
    const file = dds('DXT1', 8, 4, 2, [...half, ...half, ...block(0xffff)]);
    expect(rowLevels(file)).toEqual([1, 1, 0, 0]);
  });

  it('is nothing for a format it does not read', () => {
    expect(rowLevels(dds('ATI2', 4, 4, 1, new Array(16).fill(255)))).toBeNull();
  });
});
