import { type Hull } from './hull.js';
import type { SkinSource } from './skin.js';
import { type HighSlots, type PackedMounts } from './turrets.js';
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
export declare function turretLoader(source: SkinSource, typeId: number, signal: AbortSignal): (slots: HighSlots) => Promise<PlacedTurrets[]>;
