import { type Hull } from './hull.js';
import type { SkinSource } from './skin.js';
import { type HighSlots, type PackedMounts, type TurretIndex } from './turrets.js';
export interface LoadedTurret {
    mesh: Hull;
    maps: [skin: ImageBitmap, surface: ImageBitmap | null, normal: ImageBitmap | null];
    clip: number;
    pose: unknown;
    weapon?: string;
}
export interface PlacedTurrets {
    turret: LoadedTurret;
    mounts: PackedMounts;
    cycles?: number[];
}
export declare function json<Loaded>(url: string, signal?: AbortSignal): Promise<Loaded | null>;
export declare function bitmap(url: string, signal: AbortSignal): Promise<ImageBitmap>;
export declare function turretIndex(source: SkinSource): Promise<TurretIndex | null>;
export declare function loadModel(base: string, model: TurretIndex['models'][number], signal: AbortSignal): Promise<LoadedTurret>;
export type TurretFitter = ReturnType<typeof turretFitter>;
export declare function turretFitter(source: SkinSource, typeId: number, signal?: AbortSignal): (slots: HighSlots, subsystems?: ReadonlyArray<number>) => Promise<{
    index: TurretIndex;
    placed: Map<number, import("./turrets.ts").Placement>;
} | null>;
export declare function turretLoader(source: SkinSource, typeId: number, signal: AbortSignal): (slots: HighSlots, subsystems?: ReadonlyArray<number>) => Promise<PlacedTurrets[]>;
export declare function loadOpaques(base: string, file: string | undefined, signal: AbortSignal): Promise<PlacedTurrets[]>;
