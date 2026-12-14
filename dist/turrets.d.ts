export declare const TURRET_LOCATOR = "locator_turret_";
export declare const INSTANCE_FLOATS = 26;
export interface TurretModel {
    mesh: string;
    set: string;
    normal?: string;
    surface?: string;
    clip: number | null;
    locator: string;
}
export interface TurretIndex {
    types: Record<string, number>;
    models: TurretModel[];
}
export type TurretMounts = Record<string, number[][]>;
export type HighSlots = ReadonlyArray<number | null | undefined>;
export interface PackedMounts {
    data: Float32Array<ArrayBuffer>;
    count: number;
    mirrored: number;
}
export declare function mountRows(mounts: TurretMounts, locator: string, slot: number): number[][];
export declare function turretPlacements(slots: HighSlots, index: TurretIndex, mounts: TurretMounts): Map<number, number[][]>;
export declare function determinant(m: ArrayLike<number>, at?: number): number;
export declare function normalMatrix(m: ArrayLike<number>, out: Float32Array, at?: number): void;
export declare function packMounts(rows: number[][]): PackedMounts;
