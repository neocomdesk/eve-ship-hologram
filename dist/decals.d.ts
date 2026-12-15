import type { SkinDecal } from './skin.js';
export declare const MAX_DECALS = 48;
export declare const DECAL_COLUMN = 16;
export declare function packDecalBoxes(items: readonly SkinDecal[], repeats?: readonly number[]): Float32Array;
