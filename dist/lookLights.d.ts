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
        sizes?: number[];
        parts?: number[];
    };
    cones?: Cone[];
    planes?: Painted<PlaneSet<string>>;
    glows?: Painted<GlowSet<string>>;
    haze?: Haze;
}
interface Haze {
    items: number[][];
    tints: number[][];
}
export declare const readLookLights: (file: unknown) => LookLights;
export interface HullLights {
    lights: Light[];
    lightTones: number[][] | null;
    lightSizes: number[] | null;
    cones: Cone[];
    spins: Skin['spins'];
    moves: Skin['moves'];
    planes: Painted<PlaneSet<string>>;
    glows: Painted<GlowSet<string>>;
    haze: Haze;
}
export declare function wornLights(own: HullLights, look: LookLights): HullLights;
export {};
