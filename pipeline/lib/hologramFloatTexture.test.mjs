import { describe, expect, it } from 'vitest';
import { eightBit } from './hologramFloatTexture.mjs';

const texture = (values, format = 116) => {
  const bytes = Buffer.alloc(128 + values.length * 4);
  bytes.writeUInt32LE(1, 12);
  bytes.writeUInt32LE(values.length / 4, 16);
  bytes.writeUInt32LE(format, 84);
  values.forEach((value, i) => bytes.writeFloatLE(value, 128 + i * 4));
  return bytes;
};

describe('eightBit', () => {
  it('writes a texture of floats as blue, green, red and alpha bytes', () => {
    const made = eightBit(texture([1, 0.5, 0, 1]));
    expect([...made.subarray(128)]).toEqual([0, 128, 255, 255]);
    expect(made.readUInt32LE(84)).toBe(0);
    expect(made.readUInt32LE(88)).toBe(32);
  });

  it('refuses a value eight bits cannot hold', () => {
    expect(() => eightBit(texture([4, 0, 0, 1]))).toThrow('floats past');
  });

  it('leaves any other texture as it is', () => {
    const bytes = texture([1, 0, 0, 1], 0x31545844);
    expect(eightBit(bytes)).toBe(bytes);
  });
});
