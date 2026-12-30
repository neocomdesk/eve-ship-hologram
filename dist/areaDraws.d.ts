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
export declare function fillRuns(runs: unknown, into: Uint8Array, from: number, to: number): boolean;
export declare function areaDraws(parts: number[], runs: number[][] | null, source?: TriangleSource, lookRuns?: number[][] | null, finishes?: number[][] | null): AreaDraw[][];
export declare function groupedDraws(draws: readonly AreaDraw[]): AreaDraw[];
export type TriangleRun = Pick<AreaDraw, 'first' | 'count'>;
export declare function shownRuns(draws: readonly AreaDraw[][], shown: readonly boolean[]): TriangleRun[];
