export interface PatternTransform {
  position?: number[];
  scaling?: number[];
  rotation?: number[];
  isMirrored?: boolean;
}

const LEAST_SCALE = 1e-6;

export const isFlat = (scale: number) => Math.abs(scale) < LEAST_SCALE;

function rotationRows([x, y, z, w]: number[]) {
  const [i, j, k, r] = [x!, y!, z!, w!];
  return [
    [1 - 2 * (j * j + k * k), 2 * (i * j - k * r), 2 * (i * k + j * r)],
    [2 * (i * j + k * r), 1 - 2 * (i * i + k * k), 2 * (j * k - i * r)],
    [2 * (i * k - j * r), 2 * (j * k + i * r), 1 - 2 * (i * i + j * j)],
  ];
}

export function patternRows(transform: PatternTransform | null | undefined): number[] | null {
  const { position = [0, 0, 0], scaling, rotation = [0, 0, 0, 1], isMirrored } = transform ?? {};
  if (!scaling || isFlat(scaling[1]!) || isFlat(scaling[2]!)) return null;
  const turned = rotationRows(rotation);
  const row = (k: number) => {
    const axis = [0, 1, 2].map((i) => turned[i]![k]! / (2 * scaling[k]!));
    return [...axis, 0.5 - axis.reduce((sum, value, i) => sum + value * position[i]!, 0)].map(
      (value) => Math.round(value * 1e7) / 1e7 || 0
    );
  };
  return [...row(1), ...row(2), isMirrored ? 1 : 0];
}
