import type { Light } from './skin.js';
export declare const MAX_LIGHTS = 8192;
export declare const LITE_LIGHTS = 1024;
export declare const LIGHT_VALUES = 12;
type Rgb = [number, number, number];
export declare function saturated([r, g, b]: Rgb, saturation: number): Rgb;
export declare function lightHues(lights: readonly Light[], palette: readonly Rgb[] | undefined, tones: readonly number[][] | null): Rgb[];
export declare function packLights(lights: readonly Light[], hues: readonly Rgb[]): Float32Array<ArrayBuffer>;
export {};
