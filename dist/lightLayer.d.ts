import type { Program } from './gl.js';
import type { Light } from './skin.js';
export declare function createLightLayer(gl: WebGL2RenderingContext, program: Program): {
    set(lights: readonly Light[]): void;
    follow(slots: Uint8Array): void;
    draw(select: (program: Program) => void, time: number, fill: number): void;
};
