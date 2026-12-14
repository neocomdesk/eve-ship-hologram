import type { SkinDecal } from './skin.ts';

export const MAX_DECALS = 48;
export const DECAL_COLUMN = 16;
const ROW_FLOATS = 12;
const AXIS_FLOATS = 4;

export function packDecalBoxes(
  items: readonly SkinDecal[],
  repeats: readonly number[] = []
): Float32Array {
  const boxes = new Float32Array(MAX_DECALS * (ROW_FLOATS + AXIS_FLOATS));
  items.slice(0, MAX_DECALS).forEach(({ rows, axis }, i) => {
    boxes.set(rows, i * ROW_FLOATS);
    boxes.set([...axis.slice(0, 3), repeats[i] ?? 0], MAX_DECALS * ROW_FLOATS + i * AXIS_FLOATS);
  });
  return boxes;
}
