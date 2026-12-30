import type { TurretIndex } from './turrets.js';
export declare const SHIP_KINDS: readonly ["propulsion", "shieldBooster", "shieldHardener", "damageControl", "commandBurst", "cloak"];
export declare const BEAM_KINDS: readonly ["remoteRepair", "capacitor", "electronicWarfare", "remoteBooster", "scanner", "entosis"];
export declare const TOOL_KINDS: readonly ["mining", "tractorBeam", "salvager", "missiles"];
export type ToolKind = (typeof TOOL_KINDS)[number];
export type ShipKind = (typeof SHIP_KINDS)[number];
export type BeamKind = (typeof BEAM_KINDS)[number];
export interface KnownModule {
    id: number;
    kind: ShipKind | BeamKind;
    cycle: number;
    look: string | null;
    file: string | null;
    starts?: string;
}
export declare function knownModules(index: TurretIndex | null, modules: Iterable<number>): KnownModule[];
