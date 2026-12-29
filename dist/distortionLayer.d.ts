import { type Distortion } from './distortion.js';
import { type Program } from './gl.js';
export declare function createDistortionLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(sets: readonly Distortion<ImageBitmap>[]): void;
    gather(select: (program: Program) => void, time: number, strength: number, warp?: number, siege?: number): boolean;
    apply(cssWidth: number): void;
};
