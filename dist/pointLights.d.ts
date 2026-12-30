import { type Live } from './live.js';
import type { Posed } from './pose.js';
export declare const SPARE_LIGHTS = 64;
export declare const MAX_POINT_LIGHTS: number;
export declare const MAX_LIGHT_PROFILES = 32;
export declare const PROFILE_SAMPLES = 32;
export declare const LIGHT_FLOATS = 7;
export declare const ENGINE_LAMP = -1;
export declare const MOST_ENGINE_GAIN = 4;
export declare const glowShare: (inner?: number) => number;
export interface LightInners {
    points?: unknown;
    spots?: unknown;
    planes?: unknown;
    riders?: unknown;
    extra?: unknown;
}
export interface PackedPointLights {
    count: number;
    spots: Float32Array;
    hues: Float32Array;
    aims: Float32Array;
    profiles: Float32Array;
    spreads: Float32Array;
    riders: RiderLamp[];
    live: Pick<Live, 'apply'> | null;
}
export interface LightWaves {
    signals?: unknown;
    points?: unknown;
    spots?: unknown;
    planes?: unknown;
}
export interface SpotCones {
    spots?: unknown;
    riders?: unknown;
}
export interface RiderLamp {
    slot: number;
    part: number;
    spot: number[];
    aim: number[];
}
export interface PointGlow {
    spot: number[];
    hue: number[];
    inner: number;
}
export declare function packPointLights(entry: unknown, cones?: unknown, spotEntry?: unknown, riderEntry?: unknown, planeEntry?: unknown, extraEntry?: unknown, inners?: LightInners, spotCones?: SpotCones, waves?: LightWaves): PackedPointLights;
export declare function addGlows({ count, spots, hues, aims, spreads }: PackedPointLights, glows: PointGlow[]): number;
export declare function pointLightFade(from: PackedPointLights, to: PackedPointLights): (along: number) => PackedPointLights;
export declare function placeRiderLamps({ spots, aims, riders }: PackedPointLights, { turns, shifts }: Pick<Posed, 'turns' | 'shifts'>, centre: ArrayLike<number>, size: number): void;
