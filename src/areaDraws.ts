import { sum } from './math.ts';

export interface TriangleSource {
  triangles: Uint32Array;
  parts: number[];
}

export interface AreaDraw {
  type: number;
  look?: number;
  finish?: number;
  first: number;
  count: number;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

export function fillRuns(runs: unknown, into: Uint8Array, from: number, to: number): boolean {
  if (!Array.isArray(runs) || runs.length % 2 !== 0) return false;
  let at = from;
  for (let i = 0; i < runs.length; i += 2) {
    const value: unknown = runs[i];
    const length: unknown = runs[i + 1];
    if (!isCount(value) || value > 255 || !isCount(length) || at + length > to) return false;
    into.fill(value, at, at + length);
    at += length;
  }
  return at === to;
}

function typesOf(runs: number[][] | null, parts: number[]): Uint8Array | null {
  if (runs?.length !== parts.length) return null;
  const types = new Uint8Array(sum(parts));
  let at = 0;
  for (const [part, run] of runs.entries()) {
    const end = at + parts[part]!;
    if (!fillRuns(run, types, at, end)) return null;
    at = end;
  }
  return types;
}

export function areaDraws(
  parts: number[],
  runs: number[][] | null,
  source?: TriangleSource,
  lookRuns: number[][] | null = null,
  finishes: number[][] | null = null
): AreaDraw[][] {
  const types = typesOf(runs, source?.parts ?? parts);
  const looks = typesOf(lookRuns, source?.parts ?? parts);
  const worked = typesOf(finishes, source?.parts ?? parts);
  let triangle = 0;
  return parts.map((count) => {
    const draws: AreaDraw[] = [];
    for (const end = triangle + count; triangle < end; triangle++) {
      const at = source ? source.triangles[triangle]! : triangle;
      const type = types?.[at] ?? 0;
      const look = looks?.[at] ?? 0;
      const finish = worked?.[at] ?? 0;
      const last = draws.at(-1);
      if (last?.type === type && (last.look ?? 0) === look && (last.finish ?? 0) === finish)
        last.count += 1;
      else
        draws.push({
          type,
          ...(look ? { look } : {}),
          first: triangle,
          count: 1,
          ...(finish ? { finish } : {}),
        });
    }
    return draws;
  });
}

export function groupedDraws(draws: readonly AreaDraw[]): AreaDraw[] {
  const groups = new Map<string, AreaDraw[]>();
  for (const draw of draws) {
    const key = `${draw.type}:${draw.look ?? 0}:${draw.finish ?? 0}`;
    const group = groups.get(key);
    if (group) group.push(draw);
    else groups.set(key, [draw]);
  }
  return [...groups.values()].flat();
}

export type TriangleRun = Pick<AreaDraw, 'first' | 'count'>;

export function shownRuns(draws: readonly AreaDraw[][], shown: readonly boolean[]): TriangleRun[] {
  const runs: TriangleRun[] = [];
  draws.forEach((ranges, part) => {
    if (!shown[part]) return;
    for (const { first, count } of ranges) {
      const last = runs.at(-1);
      if (last && last.first + last.count === first) last.count += count;
      else runs.push({ first, count });
    }
  });
  return runs;
}
