import { type Shaders } from './gl.js';
export declare const MIRROR_SIZE = 256;
export declare const MIRROR_LEVELS = 7;
export declare const mirrorLobe: (level: number) => number;
export declare const skyLightShaders: Shaders;
export declare const lobeShaders: Shaders;
export declare const mixShaders: Shaders;
export declare function createMirrorSky(gl: WebGL2RenderingContext): {
    texture: WebGLTexture;
    follow(sky: WebGLTexture, share: number): void;
};
