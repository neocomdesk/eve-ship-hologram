import type { Light } from './skin.js';
export declare const MAX_LIGHTS = 1024;
export declare const LIGHT_VALUES = 8;
export declare function packLights(lights: readonly Light[]): Float32Array<ArrayBuffer>;
