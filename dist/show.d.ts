import type { ShipSet } from './ships.js';
import { type IdlePose, type Skin } from './skin.js';
import { type StanceEntry } from './stances.js';
export interface ShowOptions {
    signal: AbortSignal;
    controls?: HTMLElement | null;
    glide?: boolean;
    onLost?: () => void;
    compact?: boolean;
    pose?: Promise<IdlePose | null>;
    stances?: Promise<StanceEntry | null>;
    stance?: string;
    warps?: Promise<StanceEntry | null>;
    warp?: boolean;
}
export interface ShownShip {
    applySkin: (skin: Skin, animate: boolean) => void;
    setStance: (kind: string, animate: boolean) => void;
    setWarp: (warp: boolean, animate: boolean) => void;
    setExpanded: (expanded: boolean) => void;
    partCount: number;
}
export declare function canvasSize(width: number, height: number): [number, number];
interface PosedScene {
    readonly skinned: boolean;
    setPose(idle: IdlePose): number;
}
export declare function poseBeforeSkin(pose: Promise<IdlePose | null>, signal: AbortSignal, scene: PosedScene, posed: (reach: number) => void): Promise<void>;
export declare function showShip(canvas: HTMLCanvasElement, hologram: ShipSet, typeId: number, { signal, controls, glide, onLost, compact, pose, stances, stance, warps, warp, }: ShowOptions): Promise<ShownShip>;
export {};
