import { type Program } from './gl.js';
import type { Light } from './skin.js';
type Rgb = [number, number, number];
export declare function createLightLayer(gl: WebGL2RenderingContext, program: Program): {
    set(lights: readonly Light[], hues: readonly Rgb[], sizes: unknown): void;
    follow(slots: Uint8Array): void;
    draw(select: (program: Program) => void, time: number, fill: number, warp: number, most?: number): void;
};
export {};
