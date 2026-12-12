import type { Hull } from './hull.js';
import type { TriangleSource } from './areaDraws.js';
export interface ShownHull extends Hull {
    source?: TriangleSource;
}
export declare function dropFloatingPieces(hull: Hull, placings?: Float32Array<ArrayBuffer>[]): ShownHull;
