const PIXELS_AT = 128;
const FOURCC_AT = 84;
const MASKS_AT = 88;
const FLOATS = 116;
const BGRA_MASKS = [32, 0xff0000, 0xff00, 0xff, 0xff000000];
const PITCH_AT = 20;

function floatsOf(bytes) {
  if (bytes.length < PIXELS_AT || bytes.toString('latin1', 0, 4) !== 'DDS ') return null;
  if (bytes.readUInt32LE(FOURCC_AT) !== FLOATS) return null;
  const count = bytes.readUInt32LE(12) * bytes.readUInt32LE(16) * 4;
  return Array.from({ length: count }, (_, i) => bytes.readFloatLE(PIXELS_AT + i * 4));
}

const peakOf = (floats) =>
  floats.reduce((peak, value, i) => (i % 4 < 3 ? Math.max(peak, value) : peak), 1);

export const floatPeak = (bytes) => peakOf(floatsOf(bytes) ?? []);

export function eightBit(bytes) {
  const floats = floatsOf(bytes);
  if (!floats) return bytes;
  if (!floats.every(Number.isFinite)) throw new Error('a float that is not a number');
  const peak = peakOf(floats);
  const made = Buffer.alloc(PIXELS_AT + floats.length);
  made.set(bytes.subarray(0, PIXELS_AT));
  made.writeUInt32LE(bytes.readUInt32LE(16) * 4, PITCH_AT);
  made.writeUInt32LE(0, FOURCC_AT);
  BGRA_MASKS.forEach((mask, i) => made.writeUInt32LE(mask, MASKS_AT + i * 4));
  floats.forEach((value, i) => {
    const channel = [2, 1, 0, 3][i % 4];
    const level = channel === 3 ? value : value / peak;
    made[PIXELS_AT + (i - (i % 4)) + channel] = Math.round(Math.min(1, Math.max(0, level)) * 255);
  });
  return made;
}
