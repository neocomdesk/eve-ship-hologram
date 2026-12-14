import type { Eye } from './camera.js';
import type { Files } from './load.js';
import { type IdlePose, type Skin } from './skin.js';
import { type StanceEntry, type StanceKind, type WarpKind } from './stances.js';
export declare function createScene(gl: WebGL2RenderingContext, { hull, whole, normalMaps, nebula, grid }: Files): {
    draw: ({ position, view }: Eye, seconds?: number) => void;
    setPose: (idle: IdlePose) => number;
    setStances: (entry: StanceEntry | null) => number | null;
    setWarps: (entry: StanceEntry | null) => number | null;
    setStance: (kind: StanceKind, animate: boolean, seconds: number) => void;
    setWarp: (kind: WarpKind, animate: boolean, seconds: number) => void;
    shifting(seconds: number): boolean;
    setSkin(skin: Skin, turns: boolean): number;
    setAlive(alive: boolean): void;
    setFill(value: number): void;
    readonly skinned: boolean;
    readonly foggy: boolean;
    dropFog(): void;
};
