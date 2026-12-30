import type { TriangleRun } from './areaDraws.js';
import { type Program } from './gl.js';
import type { ActiveModule } from './moduleLooks.js';
import type { EffectBatch } from './effectLayer.js';
import type { Posed } from './pose.js';
import type { Shaders } from './shaders.js';
export declare const moduleShaders: (modules: readonly ActiveModule[]) => Shaders[];
export interface ModuleDraw {
    time: number;
    fill: number;
    away: number;
    hull: readonly TriangleRun[];
    posed: Pick<Posed, 'turns' | 'shifts'> | null;
}
export declare function createModuleLayer(gl: WebGL2RenderingContext, batch: () => EffectBatch, { centre, size, radius }: {
    centre: ArrayLike<number>;
    size: number;
    radius: number;
}): {
    run(modules: readonly ActiveModule[], moving: boolean): void;
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean): void;
    draw(select: (program: Program) => void, { time, fill, away, hull, posed }: ModuleDraw): void;
};
