import { type Emitter, type EmitterSet } from './emitters.js';
import { type Program } from './gl.js';
export declare const NOISE_UNIT = 3;
export declare const STEPS = 32;
export declare const LITE_STEPS = 8;
export declare function remembering({ program, uniform }: Program): Program;
type Uniform = Program['uniform'];
export declare const nameUnits: (gl: WebGL2RenderingContext, uniform: Uniform) => void;
export declare function setEmitter(gl: WebGL2RenderingContext, uniform: Uniform, emitter: Emitter<unknown>, share?: number): void;
export declare function createEmitterLayer(gl: WebGL2RenderingContext, waits?: boolean): {
    set(next: EmitterSet<ImageBitmap>): void;
    clear: () => void;
    restart(at: number | null): void;
    draw(select: (program: Program) => void, time: number, fill: number, lite?: boolean): void;
};
export {};
