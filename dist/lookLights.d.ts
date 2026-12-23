import type { GlowSet } from './glows.js';
import type { Cone, Light, PlaneSet, Skin } from './skin.js';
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
export declare const readLookLights: (file: unknown) => LookLights;
export interface HullLights {
    lights: Light[];
    lightTones: number[][] | null;
    cones: Cone[];
    spins: Skin['spins'];
    moves: Skin['moves'];
    planes: Painted<PlaneSet<string>>;
    glows: Painted<GlowSet<string>>;
}
export declare function wornLights(own: HullLights, look: LookLights): HullLights;
export {};
