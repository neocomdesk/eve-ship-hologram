import { type EffectDraws } from './effects.js';
import { type BeamKind, type ShipKind, type ToolKind } from './moduleKinds.js';
import type { SkinSource } from './skin.js';
import type { HighSlots } from './turrets.js';
import type { Spark } from './sparks.js';
import { type Weapon } from './weapon.js';
export type ModuleKind = 'guns' | ToolKind | BeamKind | ShipKind;
export type MissileSpeeds = Readonly<Record<number, number>>;
export interface ActiveModules {
    slots?: ReadonlyArray<number>;
    modules?: ReadonlyArray<number>;
    speeds?: MissileSpeeds;
}
export interface ModuleGroup {
    kind: ModuleKind;
    slots: number[];
    modules: number[];
}
export interface ModuleFit {
    highSlots?: HighSlots;
    modules?: ReadonlyArray<number>;
    subsystems?: ReadonlyArray<number>;
}
export declare function moduleGroups(source: SkinSource, typeId: number, { highSlots, modules, subsystems }: ModuleFit): Promise<ModuleGroup[]>;
export interface Arms {
    weapon: Weapon;
    maps: (ImageBitmap | number[])[];
    draws?: EffectDraws<ImageBitmap>;
    sparks?: Spark<ImageBitmap>[];
}
export declare function armsLoader(base: string, signal: AbortSignal): (file: string) => Promise<Arms | null>;
