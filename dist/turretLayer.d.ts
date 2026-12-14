import { type Program } from './gl.js';
import type { PlacedTurrets } from './turretLoad.js';
export declare function createTurretLayer(gl: WebGL2RenderingContext, skin: Program, shadow: Program): {
    set(placed: PlacedTurrets[]): void;
    draw(): void;
    shadow(): void;
    readonly count: number;
};
