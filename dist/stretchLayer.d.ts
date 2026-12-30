import type { Shot } from './battery.js';
import { type Program } from './gl.js';
import type { Arms } from './modules.js';
export declare function createStretchLayer(gl: WebGL2RenderingContext, { centre, size }: {
    centre: ArrayLike<number>;
    size: number;
}): {
    load({ weapon, maps }: Arms): void;
    draw(select: (program: Program) => void, shots: readonly Shot[], fill: number): void;
};
