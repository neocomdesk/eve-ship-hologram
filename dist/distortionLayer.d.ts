import { type Distortion } from './distortion.js';
import { type Flight } from './effects.js';
import { type Program } from './gl.js';
export declare function createDistortionLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(sets: readonly Distortion<ImageBitmap>[]): void;
    gather(select: (program: Program) => void, time: number, strength: number, warp?: number, siege?: number, flight?: Flight, more?: (() => void) | null): boolean;
    apply(cssWidth: number): void;
};
