import { type EffectDraws } from './effects.js';
import { type ShipKind, type ToolKind } from './moduleKinds.js';
import type { SkinSource } from './skin.js';
import type { HighSlots } from './turrets.js';
import { type Weapon } from './weapon.js';
export type ModuleKind = 'guns' | ToolKind | ShipKind;
export interface ActiveModules {
    highSlots?: ReadonlyArray<number>;
    modules?: ReadonlyArray<number>;
}
export interface ModuleGroup {
    kind: ModuleKind;
    highSlots: number[];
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
}
export declare function armsLoader(base: string, signal: AbortSignal): (file: string) => Promise<Arms | null>;
