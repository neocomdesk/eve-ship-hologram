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

export const MISSILE_MAPS = ['skin', 'glow', 'noise', 'atlas', 'clouds'] as const;

const isRow = (row: unknown, length: number): row is number[] =>
  Array.isArray(row) && row.length === length && row.every(Number.isFinite);
const areNumbers = (...values: unknown[]) => values.every(Number.isFinite);

const isLight = (light: MissileLight) =>
  isRow(light?.at, 3) &&
  isRow(light.color, 3) &&
  isRow(light.scale, 2) &&
  areNumbers(light.rate, light.flat, light.falloff);

const isTrail = (trail: Trail) =>
  isRow(trail?.toward, 3) &&
  [trail.angle, trail.speed, trail.life, trail.swirl].every((row) => isRow(row, 2)) &&
  isRow(trail.sizes, 4) &&
  isRow(trail.colors?.map((color) => color?.length), 4) &&
  trail.colors.every((color) => isRow(color, 4)) &&
  trail.life[1]! > 0 &&
  areNumbers(trail.density, trail.radius, trail.bend, trail.tile, trail.spin, trail.drag, trail.fall);

export function readMissile(value: unknown): Missile | null {
  const missile = value as Missile | null;
  if (typeof missile !== 'object' || missile === null) return null;
  const { speed, length, width, acceleration, burst } = missile;
  return areNumbers(speed, length, width, acceleration, burst) &&
    speed > 0 &&
    isRow(missile.eject, 2) &&
    isRow(missile.wander, 2) &&
    Array.isArray(missile.lights) &&
    missile.lights.every(isLight) &&
    Array.isArray(missile.trails) &&
    missile.trails.every(isTrail)
    ? missile
    : null;
}

const plus = (a: ArrayLike<number>, b: ArrayLike<number>, scale = 1): Point => [
  a[0]! + b[0]! * scale,
  a[1]! + b[1]! * scale,
  a[2]! + b[2]! * scale,
];
const minus = (a: ArrayLike<number>, b: ArrayLike<number>) => plus(a, b, -1);
const times = (a: ArrayLike<number>, scale: number) => plus([0, 0, 0], a, scale);
const lengthOf = (a: ArrayLike<number>) => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: ArrayLike<number>): Point => times(a, 1 / (lengthOf(a) || 1));
const mixed = (a: ArrayLike<number>, b: ArrayLike<number>, share: number) =>
  plus(times(a, 1 - share), b, share);
const share01 = (value: number) => Math.min(1, Math.max(0, value));

const GRADIENTS = 256;
const HASH = 43758.5453;
const gradient = (cell: number) => {
  const at = Math.sin((((cell % GRADIENTS) + GRADIENTS) % GRADIENTS) * 12.9898 + 4.1414) * HASH;
  return (at - Math.floor(at)) * 2 - 1;
};
const OCTAVES = 3;
const FADING = 1.1;

export function wander(at: number): number {
  let sum = 0;
  let size = 1;
  let x = at;
  for (let octave = 0; octave < OCTAVES; octave++) {
    const cell = Math.floor(x);
    const along = x - cell;
    const before = along * gradient(cell);
    const after = (along - 1) * gradient(cell + 1);
    sum += (before + along * along * (3 - 2 * along) * (after - before)) * size;
    size /= FADING;
    x *= 2;
  }
  return sum;
}

export function turnedFrom(forward: ArrayLike<number>, arm: ArrayLike<number>): Point {
  const [x, y, z] = [forward[0]!, forward[1]!, forward[2]!];
  if (z < -0.9999) return [arm[0]!, -arm[1]!, -arm[2]!];
  const [a, b, c] = [arm[0]!, arm[1]!, arm[2]!];
  const across = (-y * b - x * a) / (1 + z);
  return [a + x * c + x * across, b + y * c + y * across, z * c - x * a - y * b];
}

const SEEDS = 256;
const SEED_STEP = 16;
const SHORT = 1.6;
const LEAST = 0.5;
const SLACK = 0.1;
const BALL: Point = [0, 0, 0];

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

export const atSpeed = (missile: Missile, speed: number | undefined): Missile =>
  speed !== undefined && speed > 0 && Number.isFinite(speed) ? { ...missile, speed } : missile;

export function launchMissile(
  { speed, eject, acceleration, burst, wander: [reach = 0, pace = 0] }: Missile,
  { from, facing }: { from: Point; facing: ArrayLike<number> },
  target: ArrayLike<number>,
  random: () => number
): Flight {
  const outward = unit(facing);
  const nominal = lengthOf(minus(target, BALL)) / speed;
  const pacing = 1.04 - random() * 0.08;
  const near = burst * (1 - random() / 2);
  const seed = Math.floor(random() * SEEDS) * SEED_STEP;
  const rises = nominal >= SHORT;
  const power = 1 + acceleration;
  let ball = BALL;
  let start = from;
  let alive = rises ? nominal : (nominal + Math.max(LEAST, nominal)) / 2;
  let time = 0;
  let flying = 0;
  let ejecting = eject[0]!;
  let push = eject[1]!;
  let arrived = !rises;
  const flight: Flight = {
    at: from,
    from,
    forward: outward,
    wake: { at: from, from, forward: outward },
    done: false,
    step(elapsed, aimed) {
      if (flight.done || elapsed <= 0) return;
      time += elapsed;
      flight.wake = { at: flight.at, from: flight.from, forward: flight.forward };
      const away = minus(aimed, ball);
      const left = lengthOf(away);
      let drift: Point = [0, 0, 0];
      if (!arrived) {
        drift = times(unit(away), speed);
        ball = left <= speed * elapsed ? [aimed[0]!, aimed[1]!, aimed[2]!] : plus(ball, drift, elapsed);
        arrived = left <= speed * elapsed;
        alive = time + lengthOf(minus(aimed, ball)) / speed;
      } else if (rises) ball = [aimed[0]!, aimed[1]!, aimed[2]!];
      if (ejecting > 0) ejecting -= elapsed;
      else flying += elapsed;
      const total = (alive + SLACK) * pacing;
      const along = share01(flying / total);
      start = plus(plus(start, outward, push * elapsed), drift, -elapsed * (1 - along));
      push = eject[1]! * (1 - share01(3 * along) ** power);
      const end = times(minus(aimed, ball), along);
      const sway = Math.sin(Math.PI * along) ** 2 * reach;
      const noise = flying * pace + seed;
      const off = [wander(noise), wander(noise + 10.1), wander(noise + 18.3)];
      flight.from = flight.at;
      flight.at = plus(plus(ball, mixed(start, end, along ** power)), off, sway);
      const moved = minus(flight.at, flight.from);
      const far = lengthOf(moved);
      if (far > 0)
        flight.forward = unit(mixed(flight.forward, times(moved, 1 / far), Math.min(1, far * far)));
      flight.done = along >= 1 || lengthOf(minus(aimed, flight.at)) <= near;
    },
  };
  return flight;
}

export const PUFF_FLOATS = 8;
const MOST_STEP = 2000;
const HALF_TURN = Math.PI / 2;

export function thrown(
  { toward, angle: [inner = 0, outer = 0] }: Trail,
  forward: ArrayLike<number>,
  random: () => number
): Point {
  const axis = unit(turnedFrom(forward, toward));
  const widest = outer >= HALF_TURN ? Math.PI : outer;
  const lean = inner + random() * (widest - inner);
  const round = random() * 2 * Math.PI;
  const [x, y, z] = axis;
  const aside = unit(Math.abs(y) < Math.abs(x) ? [y, -x, 0] : [0, z, -y]);
  const across: Point = [
    y * aside[2] - z * aside[1],
    z * aside[0] - x * aside[2],
    x * aside[1] - y * aside[0],
  ];
  const wide = Math.sin(lean);
  return plus(
    plus(times(axis, Math.cos(lean)), aside, wide * Math.cos(round)),
    across,
    wide * Math.sin(round)
  );
}

export function puffsAlong(
  trail: Trail,
  { at, from, forward }: Wake,
  { now, elapsed, carried }: { now: number; elapsed: number; carried: number },
  random: () => number
): { puffs: number[]; carried: number } {
  const moved = lengthOf(minus(at, from));
  if (moved > MOST_STEP) return { puffs: [], carried: 0 };
  const total = carried + moved * trail.density;
  const puffs: number[] = [];
  for (let i = 0; i < Math.floor(total); i++) {
    const along = random();
    const way = thrown(trail, forward, random);
    const speed = trail.speed[0]! + random() * (trail.speed[1]! - trail.speed[0]!);
    puffs.push(
      ...plus(mixed(from, at, along), way, trail.radius),
      now - elapsed,
      ...times(way, speed),
      random()
    );
  }
  return { puffs, carried: total - Math.floor(total) };
}
