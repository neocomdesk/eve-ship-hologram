import { type MoveEntry } from "./moves.ts";
import { MAX_TURRET_BONES } from "./pose.ts";
import { type StanceEntry, type WarpKind } from "./stances.ts";
export declare const TURRET_LOCATOR = "locator_turret_";
export { MAX_TURRET_BONES };
export declare const INSTANCE_FLOATS = 26;
export interface TurretModel {
    mesh: string;
    set: string;
    normal?: string;
    surface?: string;
    clip: number | null;
    locator: string;
    pose?: string;
    weapon?: string;
}
export interface TurretPose {
    moves: MoveEntry;
    warp?: StanceEntry;
}
export interface TurretIndex {
    types: Record<string, number>;
    models: TurretModel[];
    modules?: {
        kinds?: Record<string, number[]>;
        cycles?: Record<string, number>;
        looks?: Record<string, string>;
        files?: Record<string, string>;
    };
}
export interface Placement {
    rows: number[][];
    slots: number[];
}
export type TurretMounts = Record<string, number[][]>;
export interface SubsystemEntry {
    next: number[] | null;
    mounts: TurretMounts;
}
export interface Subsystems {
    types: Record<string, string>;
    hulls: Record<string, string>;
}
export declare const isSubsystemOf: (hull: string, name: string) => boolean;
export declare function fittedMounts(hull: string, fitted: ReadonlyArray<string>, entries: ReadonlyMap<string, SubsystemEntry>): TurretMounts;
export type HighSlots = ReadonlyArray<number | null | undefined>;
export interface PackedMounts {
    data: Float32Array<ArrayBuffer>;
    count: number;
    mirrored: number;
    slots: number[];
}
export declare const isMount: (row: unknown) => row is number[];
export declare function mountRows(mounts: TurretMounts, locator: string, slot: number, nth?: number): number[][];
export declare function turretPlacements(slots: HighSlots, index: TurretIndex, mounts: TurretMounts): Map<number, Placement>;
export declare function determinant(m: ArrayLike<number>, at?: number): number;
export declare function normalMatrix(m: ArrayLike<number>, out: Float32Array, at?: number): void;
export declare function packMounts(rows: number[][], slots?: number[]): PackedMounts;
export type TurretPoser = NonNullable<ReturnType<typeof turretPoser>>;
export declare function turretPoser(entry: unknown, vertices: number, kind: WarpKind): {
    bones: Uint8Array<ArrayBufferLike>;
    turns: Float32Array<ArrayBufferLike>;
    shifts: Float32Array<ArrayBufferLike>;
    request(to: WarpKind, animate: boolean, starts: number, now?: number): void;
    moving: (seconds: number) => boolean;
    pose(now: number, loop: number | null): void;
} | null;
