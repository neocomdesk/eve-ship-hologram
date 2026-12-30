import type { TurretIndex } from './turrets.js';
export declare const SHIP_KINDS: readonly ["propulsion", "shieldBooster", "shieldHardener", "armorHardener", "damageControl", "commandBurst"];
export type ShipKind = (typeof SHIP_KINDS)[number];
export interface KnownModule {
    id: number;
    kind: ShipKind;
    cycle: number;
    look: string | null;
    file: string | null;
}
export declare function knownModules(index: TurretIndex | null, modules: Iterable<number>): KnownModule[];
