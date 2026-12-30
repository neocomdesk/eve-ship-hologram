import type { Shot } from './battery.js';
import { type Program } from './gl.js';
import type { Arms } from './modules.js';
export interface MissileHull {
    centre: ArrayLike<number>;
    size: number;
}
export declare function createMissileLayer(gl: WebGL2RenderingContext, { centre, size }: MissileHull, random?: () => number): {
    load({ weapon, maps }: Arms): void;
    clear: () => void;
    setSun(towards: ArrayLike<number>): void;
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean, shots: readonly Shot[], target: ArrayLike<number>): void;
    draw(select: (program: Program) => void, fill: number): void;
};
