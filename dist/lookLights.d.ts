import type { GlowSet } from './glows.js';
import type { Cone, Light, PlaneSet } from './skin.js';
interface Painted<Set> {
    sets: Set[];
    tints: number[][];
}
export interface LookLights {
    lamps?: {
        rows: Light[];
        tones?: number[][];
        parts?: number[];
    };
    cones?: Cone[];
    planes?: Painted<PlaneSet<string>>;
    glows?: Painted<GlowSet<string>>;
}
export declare function readLookLights(file: unknown): LookLights;
interface Riding {
    lights?: number[];
    cones?: number[];
}
export declare function withLookParts<Entry extends Riding>(entry: Entry | null, { lamps, cones }: LookLights): Entry | null;
export {};
