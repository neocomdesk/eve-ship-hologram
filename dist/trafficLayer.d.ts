import { type Program } from './gl.js';
import { type Shaders } from './shaders.js';
import { type TrafficDraw } from './traffic.js';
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
