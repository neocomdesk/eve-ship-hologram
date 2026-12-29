export const HAZE_FLOATS = 20;

export function packHaze(
  items: readonly number[][],
  tints: readonly number[][]
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(items.length * HAZE_FLOATS);
  items.forEach((item, i) => {
    const [px = 0, py = 0, pz = 0, x = 0, y = 0, z = 0, w = 1, sx = 0, sy = 0, sz = 0] = item;
    const [falloff = 0, sourceSize = 0, sourceBrightness = 0, boost = 0, slot = 0, part = 0] =
      item.slice(10);
    const [r = 0, g = 0, b = 0] = tints[slot] ?? [];
    data.set([px, py, pz, falloff, x, y, z, w, sx, sy, sz, sourceSize], i * HAZE_FLOATS);
    data.set([r, g, b, sourceBrightness, boost, part, 0, 0], i * HAZE_FLOATS + 12);
  });
  return data;
}
