import type { Vec } from './battery.js';
import type { BeamShot } from './beamLayer.js';
import type { ActiveModule, ModuleLook } from './moduleLooks.js';
import { type Moment } from './moduleRuns.js';
export type BeamLook = Extract<ModuleLook, {
    kind: 'beam';
}>;
export declare function halfSizes(vertexData: ArrayLike<number>): Vec;
export declare function edgeToward(sizes: Vec, bounds: number, target: Vec): Vec;
export declare function pulseTime({ beam: { start }, paced }: BeamLook, { since, cycle }: Moment): number;
export declare function createShipBeams({ vertexData }: {
    vertexData: ArrayLike<number>;
}): {
    run(modules: readonly ActiveModule[], moving: boolean): void;
    readonly looks: ({
        kind: "beam";
        draws: import("./effects.ts").EffectDraws<ImageBitmap>;
    } & import("./beam.ts").ShipBeam)[];
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean): void;
    shots(target: Vec): BeamShot[];
};
