import { type Particles } from './fog.js';
import { type Program } from './gl.js';
export declare function createFogLayer(gl: WebGL2RenderingContext, over?: boolean): {
    set({ draws, masks: maskDraws }: Particles<ImageBitmap>): void;
    clear(): void;
    draw(select: (program: Program) => void, time: number, fill: number): void;
};
