import { type ShipBeam } from './beam.js';
import { type KnownModule } from './moduleKinds.js';
import { type CloakLook } from './cloak.js';
import { type EffectDraws } from './effects.js';
import { type Played } from './played.js';
import type { SkinSource } from './skin.js';
import type { LookCurve } from './weapon.js';
export interface LookPart {
    constants: number[][];
    maps: ImageBitmap[];
}
export type ModuleLook = ({
    kind: 'shield';
    shape: number[];
} & LookPart) | {
    kind: 'overlay';
    length: number;
    layers: (LookPart & {
        curves: LookCurve[];
    })[];
} | ({
    kind: 'burst';
} & Played<ImageBitmap>) | ({
    kind: 'beam';
    draws: EffectDraws<ImageBitmap>;
} & ShipBeam) | ({
    kind: 'cloak';
} & CloakLook<ImageBitmap>);
export interface ActiveModule {
    id: number;
    kind: KnownModule['kind'];
    cycle: number;
    look: ModuleLook | null;
}
export declare function moduleLoader(source: SkinSource, typeId: number, signal: AbortSignal): (modules: ReadonlyArray<number>) => Promise<ActiveModule[]>;
