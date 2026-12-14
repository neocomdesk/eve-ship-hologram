export const MAX_SPOTLIGHTS = 512;
export const SPOTLIGHT_NUMBERS = 25;
export const SPOTLIGHT_FLOATS = 28;
const CONE = 24;

export interface SpotlightSet<Texture> {
  cone: Texture;
  glow: Texture;
  zOffset: number;
  items: number[][];
}

const isSet = (set: unknown): set is SpotlightSet<string> => {
  const { cone, glow, zOffset, items } = (set ?? {}) as Partial<SpotlightSet<unknown>>;
  return (
    typeof cone === 'string' &&
    typeof glow === 'string' &&
    typeof zOffset === 'number' &&
    Array.isArray(items) &&
    items.every((item) => Array.isArray(item) && item.length === SPOTLIGHT_NUMBERS)
  );
};

export function readSpotlights(sets: unknown): SpotlightSet<string>[] {
  return Array.isArray(sets) && sets.every(isSet) ? sets : [];
}

export function packSpotlights(
  items: readonly number[][],
  slotOf: (cone: number) => number
): Float32Array {
  const shown = items.slice(0, MAX_SPOTLIGHTS);
  const packed = new Float32Array(shown.length * SPOTLIGHT_FLOATS);
  shown.forEach((item, i) => {
    const n = (at: number) => item[at] ?? 0;
    const cone = n(CONE);
    packed.set(
      [
        ...[0, 1, 2, 9, 3, 4, 5, 10, 6, 7, 8, 11].map(n),
        n(12),
        n(13),
        n(14),
        cone < 0 ? 0 : slotOf(cone),
        n(15),
        n(16),
        n(17),
        0,
        n(18),
        n(19),
        n(20),
        0,
        n(21),
        n(22),
        n(23),
        0,
      ],
      i * SPOTLIGHT_FLOATS
    );
  });
  return packed;
}
