import { type GunRig } from './gunRig.js';
import type { MissileSpeeds } from './modules.js';
import type { Posed } from './pose.js';
import { type PlayedStretch, type Weapon } from './weapon.js';
export type Vec = [number, number, number];
export interface GunMount {
    matrix: ArrayLike<number>;
    part: number;
}
export interface GunSet {
    slot: number;
    weapon: Weapon;
    cycle: number;
    mounts: GunMount[];
}
export interface FiredStretch extends PlayedStretch {
    from: Vec;
    facing: Vec;
    roll: number;
    quads: number;
    stretch: number;
}
export interface Shot {
    firing: object;
    weapon: Weapon;
    speed: number | undefined;
    to: Vec;
    stretches: FiredStretch[];
    since: number;
    ended: number | null;
    cycle: number;
}
export type HullPose = Pick<Posed, 'turns' | 'shifts'> | null;
export declare function placedMount({ matrix: m, part }: GunMount, hull: HullPose): {
    place: (point: Vec) => Vec;
    turn: (way: Vec) => Vec;
    up: Vec;
    aim(target: Vec): Vec;
};
export interface BatteryNeeds {
    random?: () => number;
    clear?: (from: Vec, to: Vec) => boolean;
}
export type Battery = ReturnType<typeof createBattery>;
export declare function createBattery(sets: GunSet[], { random, clear }?: BatteryNeeds): {
    add(set: GunSet): GunRig[];
    want(slots: ReadonlySet<number>, flown?: MissileSpeeds): void;
    hold(on: boolean): void;
    stow(): void;
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean, hull: HullPose, aimAt: (after: number) => Vec, loop?: number): Shot[];
};
