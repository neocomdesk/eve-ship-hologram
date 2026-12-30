export type Point = [number, number, number];
export interface MissileLight {
    at: number[];
    color: number[];
    scale: number[];
    rate: number;
    flat: number;
    falloff: number;
}
export interface Trail {
    density: number;
    radius: number;
    toward: number[];
    angle: number[];
    speed: number[];
    life: number[];
    sizes: number[];
    colors: number[][];
    bend: number;
    tile: number;
    spin: number;
    drag: number;
    fall: number;
    swirl: number[];
}
export interface Missile {
    speed: number;
    length: number;
    width: number;
    eject: number[];
    acceleration: number;
    burst: number;
    wander: number[];
    lights: MissileLight[];
    trails: Trail[];
}
export declare const MISSILE_MAPS: readonly ["skin", "glow", "noise", "atlas", "clouds"];
export declare function readMissile(value: unknown): Missile | null;
export declare function wander(at: number): number;
export declare function turnedFrom(forward: ArrayLike<number>, arm: ArrayLike<number>): Point;
export interface Wake {
    at: Point;
    from: Point;
    forward: Point;
}
export interface Flight extends Wake {
    wake: Wake;
    done: boolean;
    step(elapsed: number, target: ArrayLike<number>): void;
}
export declare const atSpeed: (missile: Missile, speed: number | undefined) => Missile;
export declare function launchMissile({ speed, eject, acceleration, burst, wander: [reach, pace] }: Missile, { from, facing }: {
    from: Point;
    facing: ArrayLike<number>;
}, target: ArrayLike<number>, random: () => number): Flight;
export declare const PUFF_FLOATS = 8;
export declare function thrown({ toward, angle: [inner, outer] }: Trail, forward: ArrayLike<number>, random: () => number): Point;
export declare function puffsAlong(trail: Trail, { at, from, forward }: Wake, { now, elapsed, carried }: {
    now: number;
    elapsed: number;
    carried: number;
}, random: () => number): {
    puffs: number[];
    carried: number;
};
