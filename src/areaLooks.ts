export interface AreaLook {
  cut: boolean;
  paint: number;
  heat: number[] | null;
  tone: number;
}

export const PLAIN_LOOK: AreaLook = { cut: false, paint: 1, heat: null, tone: 0 };

export interface AreaLooks {
  runs: number[][];
  looks: AreaLook[];
}

const HEAT_VALUES = 12;

const isHeat = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length === HEAT_VALUES && value.every(Number.isFinite);

export function readAreaLooks(entry: unknown): AreaLooks | null {
  const { runs, looks } = (entry ?? {}) as { runs?: unknown; looks?: unknown };
  if (!Array.isArray(runs) || !Array.isArray(looks)) return null;
  return {
    runs: runs as number[][],
    looks: [
      PLAIN_LOOK,
      ...looks.map((look): AreaLook => {
        const { cut, paint, heat, tone } = (look ?? {}) as Record<string, unknown>;
        return {
          cut: cut === true,
          paint: typeof paint === 'number' ? paint : 1,
          heat: isHeat(heat) ? heat : null,
          tone: typeof tone === 'number' ? tone : 0,
        };
      }),
    ],
  };
}
