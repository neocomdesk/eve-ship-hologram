import { type Program } from './gl.js';
import type { WarpKind } from './stances.js';
import type { PlacedTurrets } from './turretLoad.js';
export declare function createTurretLayer(gl: WebGL2RenderingContext, skin: Program, shadow: Program): {
    set(placed: PlacedTurrets[]): void;
    draw(): void;
    shadow(): void;
    readonly count: number;
    setWarp(kind: WarpKind, animate: boolean, starts: number, now: number): void;
    moving(seconds: number): boolean;
    pose(now: number, loop: number | null): void;
};
