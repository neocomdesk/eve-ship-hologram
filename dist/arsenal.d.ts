import type { EffectBatch } from './effectLayer.js';
import type { Program } from './gl.js';
import { type Solid } from './lineOfFire.js';
import type { ActiveModule } from './moduleLooks.js';
import type { Arms, MissileSpeeds } from './modules.js';
import type { PointGlow } from './pointLights.js';
import type { Posed } from './pose.js';
import type { TurretLayer } from './turretLayer.js';
import type { LoadedTurret, PlacedTurrets } from './turretLoad.js';
export interface ArsenalHull extends Solid {
    centre: ArrayLike<number>;
    size: number;
    radius: number;
}
export declare function createArsenal(gl: WebGL2RenderingContext, hull: ArsenalHull, layer: Pick<TurretLayer, 'arm' | 'aim'>, batch: () => EffectBatch): {
    place(next: PlacedTurrets[]): void;
    arm(turret: LoadedTurret, arms: Arms): void;
    want(next: ReadonlySet<number>, flown?: MissileSpeeds): void;
    run(modules: readonly ActiveModule[], moving: boolean): void;
    hold(on: boolean): void;
    stow(): void;
    recall(): void;
    setSun: (towards: ArrayLike<number>) => void;
    readonly aiming: boolean;
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean, pose: Posed | null, loop: number, seconds: number): void;
    draw(select: (program: Program) => void, eye: ArrayLike<number>, time: number, fill: number): void;
    glows(): PointGlow[];
};
