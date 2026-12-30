import type { ShipFiles, ShipSet } from './ships.js';
import type { BodyLook, SkinIndex, SkinSource } from './skin.js';
interface BodyRow extends ShipFiles {
    look: string;
}
interface BodyList {
    subsystems?: Record<string, [slot: number, variant: number]>;
    bodies?: Record<string, BodyRow>;
}
export interface Body {
    name: string | null;
    ships: ShipSet;
    skins: SkinSource;
}
export declare function bodyVariant(list: BodyList, subsystems: ReadonlyArray<number>): string | null;
export declare function withBody(index: SkinIndex | null, look: BodyLook | null, typeId: number, hull: string): SkinIndex | null;
export declare function bodySource(skins: SkinSource): (ships: ShipSet, typeId: number, subsystems: ReadonlyArray<number>) => Promise<Body>;
export {};
