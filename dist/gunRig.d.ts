import type { GunClip, Weapon } from './weapon.js';
export declare const elevationOf: (aim: ArrayLike<number>) => number;
export declare const BEAR_SLACK: number;
export declare function bears({ aim: { pitch } }: Weapon, aim: ArrayLike<number>): boolean;
export type GunRig = ReturnType<typeof createGunRig>;
export declare function createGunRig({ aim: { height, pitch, arms }, rig }: Weapon): {
    turns: Float32Array<ArrayBuffer>;
    shifts: Float32Array<ArrayBuffer>;
    pose(aim: ArrayLike<number>, influence: number, clip: GunClip, seconds: number): void;
    muzzle(index: number): [number, number, number];
    facing(index: number): [number, number, number];
};
