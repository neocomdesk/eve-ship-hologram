export declare const SWITCH_MS = 1300;
export type SkinTransition = 'blocks' | 'line';
export interface Running {
    kind: 'reveal' | 'sweep';
    progress: number;
}
export interface SkinStep {
    kind: 'reveal' | 'sweep' | 'instant';
    keep: boolean;
    from: number;
}
export declare function nextSkinStep(skinned: boolean, animate: boolean, running: Running | null): SkinStep;
export declare const layersDue: (progress: number) => boolean;
export declare const layerDip: (progress: number, changed: boolean) => number;
export declare function layerLook(skin: {
    lights: unknown;
    lightTones: unknown;
    lightSizes?: unknown;
    cones: unknown;
    colors: {
        lightColors?: unknown;
        spotlight?: unknown;
    };
    spotlights: unknown;
    planes: unknown;
    planeTints: unknown;
    haze?: unknown;
    hazeTints?: unknown;
    glows: unknown;
    glowTints: unknown;
    effects: unknown;
    smartLights: unknown;
}): string;
