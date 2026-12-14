import { type Hull } from './hull.js';
import type { SkinSource } from './skin.js';
import { type HighSlots, type PackedMounts, type TurretIndex } from './turrets.js';
export interface LoadedTurret {
    mesh: Hull;
    maps: [skin: ImageBitmap, surface: ImageBitmap | null, normal: ImageBitmap | null];
    clip: number;
    pose: unknown;
}
export interface PlacedTurrets {
    model: number;
    turret: LoadedTurret;
    mounts: PackedMounts;
}
export declare function loadModel(base: string, model: TurretIndex['models'][number], signal: AbortSignal): Promise<LoadedTurret>;
export declare function turretLoader(source: SkinSource, typeId: number, signal: AbortSignal): (slots: HighSlots, subsystems?: ReadonlyArray<number>) => Promise<PlacedTurrets[]>;
export declare function loadOpaques(base: string, file: string | undefined, signal: AbortSignal): Promise<PlacedTurrets[]>;
