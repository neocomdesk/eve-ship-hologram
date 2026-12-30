import type { TriangleRun } from './areaDraws.js';
import { type CloakLook, type Veil } from './cloak.js';
import { type Program } from './gl.js';
import type { Posed } from './pose.js';
export interface CloakDraw {
    veil: Veil;
    time: number;
    fill: number;
    hull: readonly TriangleRun[];
    posed: Pick<Posed, 'turns' | 'shifts'> | null;
}
export declare function createCloakLayer(gl: WebGL2RenderingContext, { centre, size }: {
    centre: ArrayLike<number>;
    size: number;
}): {
    draw(select: (program: Program) => void, look: CloakLook<ImageBitmap>, frame: CloakDraw): void;
    bend(select: (program: Program) => void, look: CloakLook<ImageBitmap>, frame: CloakDraw): void;
};
