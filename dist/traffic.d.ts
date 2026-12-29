import { type Program } from './gl.js';
import { type Shaders } from './shaders.js';
export interface TrafficDraw<Texture> {
    track: number[];
    width: number;
    rows: number;
    instances: number[];
    map: Texture;
    frame: number[];
    unit: number;
    glow1: number[];
    glow2: number[];
    booster: number[];
    sizes: number[];
    path: number[];
    sprite: number[];
}
export declare const INSTANCE_FLOATS = 8;
export declare function isTraffic(value: unknown): value is TrafficDraw<string>;
export declare const trafficShaders: Shaders;
type Flight = TrafficDraw<ImageBitmap> & {
    warp: number;
};
export declare function createTraffic(gl: WebGL2RenderingContext, mapUnit: number, trackUnit: number): {
    program: Program;
    readonly sets: number;
    set(sets: readonly Flight[], textureOf: (image: ImageBitmap) => WebGLTexture): void;
    draw(time: number, fillOf: (warp: number) => number, cover: number): void;
    release: () => void;
};
export {};
