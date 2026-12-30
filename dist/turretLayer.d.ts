import { type Program } from './gl.js';
import type { GunRig } from './gunRig.js';
import type { WarpKind } from './stances.js';
import type { LoadedTurret, PlacedTurrets } from './turretLoad.js';
export type TurretLayer = ReturnType<typeof createTurretLayer>;
export declare function createTurretLayer(gl: WebGL2RenderingContext, skin: Program, shadow: Program): {
    set(placed: PlacedTurrets[]): void;
    dropUnplaced(): void;
    arm(turret: LoadedTurret, vertices: Uint8Array): void;
    aim(rigs: ReadonlyMap<LoadedTurret, GunRig[]> | null): void;
    draw(): void;
    shadow(): void;
    readonly count: number;
    setWarp(kind: WarpKind, animate: boolean, starts: number, now: number): void;
    moving(seconds: number): boolean;
    pose(now: number, loop: number | null): void;
};
