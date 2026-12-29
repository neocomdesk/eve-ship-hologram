import { type ShownHull } from './floatingPieces.js';
import { type Hull } from './hull.js';
import type { ShipSet } from './ships.js';
export interface Files {
    hull: ShownHull;
    whole: Hull;
    normalMaps: ImageBitmap[];
    nebula: Promise<ImageBitmap[]>;
    grid: ImageBitmap;
}
export declare function loadFaces(urls: string[], signal: AbortSignal): Promise<ImageBitmap[]>;
export declare function loadFiles(hologram: ShipSet, typeId: number, signal: AbortSignal): Promise<Files>;
