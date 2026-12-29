import { type EmitterSet } from './emitters.js';
import { type Program } from './gl.js';
export declare function createEmitterLayer(gl: WebGL2RenderingContext, waits?: boolean): {
    set(next: EmitterSet<ImageBitmap>): void;
    clear: () => void;
    restart(at: number | null): void;
    draw(select: (program: Program) => void, time: number, fill: number, lite?: boolean): void;
};
