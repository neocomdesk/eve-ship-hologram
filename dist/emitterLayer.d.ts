import type { EmitterSet } from './emitters.js';
import { type Program } from './gl.js';
export declare function createEmitterLayer(gl: WebGL2RenderingContext): {
    set(next: EmitterSet<ImageBitmap>): void;
    clear: () => void;
    draw(select: (program: Program) => void, time: number, fill: number, lite?: boolean): void;
};
