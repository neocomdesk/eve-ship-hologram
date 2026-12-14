import { type FogDraw } from './fog.js';
import { type Program } from './gl.js';
export declare function createFogLayer(gl: WebGL2RenderingContext): {
    set(draws: readonly FogDraw<ImageBitmap>[]): void;
    clear(): void;
    draw(select: (program: Program) => void, time: number, fill: number): void;
};
