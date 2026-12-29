import type { IdlePose } from './skin.js';
import { type StanceEntry } from './stances.js';
export interface SiegeEntry extends StanceEntry {
    unit: number;
    from: number[];
    bones: number[];
    riders: number[];
    vertices: number[];
    lights?: number[];
    cones?: number[];
    engines?: number[];
    mounts?: unknown;
}
export declare function withSiege(idle: IdlePose, warps: StanceEntry | null, siege: SiegeEntry): {
    pose: IdlePose;
    warps: StanceEntry | null;
    fits: boolean;
};
