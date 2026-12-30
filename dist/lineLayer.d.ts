import { type Program } from './gl.js';
import { type LineDraw } from './lines.js';
import { type Shaders } from './shaders.js';
export declare const lineShaders: Shaders;
type Lines = LineDraw<ImageBitmap> & {
    warp: number;
};
export declare function createLines(gl: WebGL2RenderingContext, mapUnit: number): {
    program: Program;
    readonly sets: number;
    set(sets: readonly Lines[], textureOf: (image: ImageBitmap) => WebGLTexture): void;
    draw(fillOf: (warp: number) => number, cover: number): void;
    release: () => void;
};
export {};
