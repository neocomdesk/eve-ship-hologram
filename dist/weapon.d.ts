import { type Beam } from './beam.js';
import { type Missile } from './missile.js';
import { type Spark } from './sparks.js';
import { type WeaponKind } from './weaponKinds.js';
export type Keys = number[][];
export interface GunClip {
    duration: number;
    steps: number;
    tracks: [turns: Keys, shifts: Keys][];
}
export interface LookCurve {
    at?: number;
    to: number | 'brightness' | 'color';
    column?: number;
    scale: number;
    keys?: Keys[];
    value?: number[];
}
export interface StretchLight {
    at: number[];
    radius: number;
    color: number[];
    brightness: number;
    inner?: number;
    noise: number[];
}
export interface Stretch {
    delay: number;
    quads: number;
    constants: number[][];
    light?: StretchLight;
    curves: LookCurve[];
}
export interface WeaponLook {
    kind: WeaponKind | 'beam' | 'missile';
    loops: boolean;
    duration?: number;
    maps: (string | number[])[];
    stretches: Stretch[];
    beam?: Beam;
    missile?: Missile;
    sparks?: Spark[];
}
export interface GunRigData {
    bones: number[][];
    parts: number[][];
    vertices: number[];
    muzzles: number[];
    active: GunClip;
    fires: GunClip[];
}
export interface GunAim {
    height: number;
    pitch: number[];
    arms: number[][];
}
export interface Weapon {
    aim: GunAim;
    tracking: number;
    random: boolean;
    cycle: [positions: number, step: number];
    look: WeaponLook;
    rig: GunRigData;
}
export declare function readWeapon(value: unknown): Weapon | null;
export declare function gunVertices({ vertices }: GunRigData, count: number): Uint8Array<ArrayBuffer> | null;
export declare function keyedValue(keys: Keys, time: number): number;
export interface PlayedStretch {
    time: number;
    constants: Float32Array;
    light: {
        brightness: number;
        color: number[];
    } | null;
}
export declare function playedLook({ stretches, }: {
    stretches: Pick<Stretch, 'constants' | 'light' | 'curves' | 'delay'>[];
}): (since: number) => PlayedStretch[];
export declare const loopEnds: ({ beam }: WeaponLook) => {
    opens: number;
    closes: number;
};
export declare function lookSeconds({ kind, stretches, duration, sparks }: WeaponLook): number;
