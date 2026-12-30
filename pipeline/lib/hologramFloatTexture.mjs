const PIXELS_AT = 128;
const FOURCC_AT = 84;
const MASKS_AT = 88;
const FLOATS = 116;
const BGRA_MASKS = [32, 0xff0000, 0xff00, 0xff, 0xff000000];
const PITCH_AT = 20;
const ROUNDING = 1.01;

export function eightBit(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < PIXELS_AT || view.getUint32(FOURCC_AT, true) !== FLOATS) return bytes;
  const [height, width] = [view.getUint32(12, true), view.getUint32(16, true)];
  const made = Buffer.alloc(PIXELS_AT + width * height * 4);
  made.set(bytes.subarray(0, PIXELS_AT));
  made.writeUInt32LE(width * 4, PITCH_AT);
  made.writeUInt32LE(0, FOURCC_AT);
  BGRA_MASKS.forEach((mask, i) => made.writeUInt32LE(mask, MASKS_AT + i * 4));
  for (let i = 0; i < width * height * 4; i++) {
    const value = view.getFloat32(PIXELS_AT + i * 4, true);
    if (!(value >= 0 && value <= ROUNDING)) throw new Error('floats past what eight bits hold');
    const channel = [2, 1, 0, 3][i % 4];
    made[PIXELS_AT + (i - (i % 4)) + channel] = Math.round(Math.min(1, value) * 255);
  }
  return made;
}
