import { describe, expect, it } from 'vitest';
import {
  atSpeed,
  launchMissile,
  PUFF_FLOATS,
  puffsAlong,
  readMissile,
  thrown,
  turnedFrom,
  wander,
  type Missile,
  type Trail,
} from './missile.ts';

const trail = (change: Partial<Trail> = {}): Trail => ({
  density: 0.5,
  radius: 0,
  toward: [0, 1, 0],
  angle: [0, 3.14],
  speed: [0, 20],
  life: [0.2, 0.5],
  sizes: [18, 1, 1, 0.2],
  colors: [[1, 0, 0, 1], [1, 0, 0, 1], [1, 0, 0, 1], [0, 0, 0, 0]],
  bend: 1,
  tile: 1,
  spin: 0.6,
  drag: 0,
  fall: 0,
  swirl: [0, 1],
  ...change,
});
const missile = (change: Partial<Missile> = {}): Missile => ({
  speed: 1000,
  length: 8,
  width: 1,
  eject: [0.3, 250],
  acceleration: 1,
  burst: 0,
  wander: [0, 1],
  lights: [{ at: [0, 0, -1], color: [1, 1, 1], scale: [1, 2], rate: 0.2, flat: 1, falloff: 100 }],
  trails: [trail()],
  ...change,
});
const half = () => 0.5;
const far = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

function flown(own: Missile, target: number[], limit = 60) {
  const flight = launchMissile(own, { from: [0, 20, 0], facing: [0, 1, 0] }, target, half);
  const places = [flight.at];
  let seconds = 0;
  while (!flight.done && seconds < limit) {
    flight.step(1 / 60, target);
    seconds += 1 / 60;
    places.push(flight.at);
  }
  return { flight, places, seconds };
}

describe('readMissile', () => {
  it('takes a whole missile, and nothing with a part missing', () => {
    expect(readMissile(missile())).toEqual(missile());
    expect(readMissile(null)).toBeNull();
    expect(readMissile(missile({ speed: 0 }))).toBeNull();
    expect(readMissile({ ...missile(), eject: [1] })).toBeNull();
    expect(readMissile(missile({ trails: [trail({ colors: [[1, 1, 1, 1]] })] }))).toBeNull();
    expect(readMissile({ ...missile(), lights: [{ at: [0, 0, 0] }] })).toBeNull();
  });
});

describe('atSpeed', () => {
  it('takes a speed over the listed one, unless it is missing or no speed', () => {
    expect(atSpeed(missile(), 2000)).toEqual(missile({ speed: 2000 }));
    for (const none of [undefined, 0, -5, NaN, Infinity])
      expect(atSpeed(missile(), none)).toEqual(missile());
  });
});

describe('launchMissile', () => {
  it('leaves along the tube and then turns to the target', () => {
    const { places, flight, seconds } = flown(missile(), [6000, 0, 0]);
    expect(places[12]![1]).toBeGreaterThan(50);
    expect(Math.abs(places[12]![0])).toBeLessThan(60);
    expect(flight.forward[0]).toBeGreaterThan(0.9);
    expect(far(flight.at, [6000, 0, 0])).toBeLessThan(100);
    expect(seconds).toBeGreaterThan(5.5);
    expect(seconds).toBeLessThan(7.5);
  });

  it('never jumps, on a long flight or a short one', () => {
    for (const target of [[6000, 0, 0], [900, 0, 300]]) {
      const { places, flight } = flown(missile(), target);
      expect(far(flight.at, target)).toBeLessThan(100);
      const steps = places.slice(1).map((place, i) => far(place, places[i]!));
      expect(Math.max(...steps)).toBeLessThan(130);
    }
  });

  it('still turns to the target and meets it at a pilot’s higher speed', () => {
    const quick = flown(atSpeed(missile(), 2000), [6000, 0, 0]);
    expect(quick.seconds).toBeLessThan(flown(missile(), [6000, 0, 0]).seconds * 0.6);
    expect(quick.flight.forward[0]).toBeGreaterThan(0.9);
    expect(far(quick.flight.at, [6000, 0, 0])).toBeLessThan(100);
    const steps = quick.places.slice(1).map((place, i) => far(place, quick.places[i]!));
    expect(Math.max(...steps)).toBeLessThan(260);
  });

  it('goes out short of the target when it bursts at a distance', () => {
    const { flight } = flown(missile({ burst: 400 }), [6000, 0, 0]);
    expect(far(flight.at, [6000, 0, 0])).toBeLessThanOrEqual(300);
    expect(far(flight.at, [6000, 0, 0])).toBeGreaterThan(100);
  });

  it('follows a target that moves', () => {
    const flight = launchMissile(missile(), { from: [0, 0, 0], facing: [0, 1, 0] }, [6000, 0, 0], half);
    let z = 0;
    while (!flight.done) flight.step(1 / 60, [6000, 0, (z += 5)]);
    expect(far(flight.at, [6000, 0, z])).toBeLessThan(120);
  });
  it('starts its wander on a whole step of the noise, so none of it goes sideways at first', () => {
    const own = missile({ eject: [0, 0], wander: [1000, 0] });
    const target = [0, 0, 10000];
    const flight = launchMissile(own, { from: [0, 0, 0], facing: [0, 0, 1] }, target, () => 0.3);
    for (let i = 0; i < 300; i++) flight.step(1 / 60, target);
    expect(flight.at[0]).toBeCloseTo(0, 6);
    expect(Math.abs(flight.at[1])).toBeGreaterThan(1);
  });
});

describe('turnedFrom', () => {
  it('turns an arm as the nose turns from straight ahead', () => {
    expect(turnedFrom([0, 0, 1], [1, 2, 3])).toEqual([1, 2, 3]);
    turnedFrom([1, 0, 0], [0, 0, 1]).forEach((value, i) => expect(value).toBeCloseTo([1, 0, 0][i]!));
    turnedFrom([0, 0, -1], [0, 1, 0]).forEach((value, i) => expect(value).toBeCloseTo([0, -1, 0][i]!));
    const forward = [0.48, 0.6, 0.64];
    turnedFrom(forward, [0, 0, 1]).forEach((value, i) => expect(value).toBeCloseTo(forward[i]!));
    expect(Math.hypot(...turnedFrom(forward, [0, 1, 0]))).toBeCloseTo(1);
  });
});

describe('the wake of a flight', () => {
  it('is the way it came the frame before, so the flame starts behind the body', () => {
    const flight = launchMissile(missile(), { from: [0, 0, 0], facing: [0, 1, 0] }, [0, 0, 5000], half);
    const way = Array.from({ length: 4 }, () => {
      const { at, from } = flight;
      flight.step(0.05, [0, 0, 5000]);
      expect(flight.wake.at).toEqual(at);
      expect(flight.wake.from).toEqual(from);
      return Math.hypot(...flight.wake.at.map((value, i) => value - flight.at[i]!));
    });
    expect(Math.min(...way)).toBeGreaterThan(0);
  });
});

describe('puffsAlong', () => {
  const flight = { from: [0, 0, 0] as const, at: [10, 0, 0] as const, forward: [1, 0, 0] as const };
  const moved = { from: [...flight.from], at: [...flight.at], forward: [...flight.forward] } as never;

  it('leaves puffs by the metre, each born where the missile was', () => {
    const { puffs, carried } = puffsAlong(trail({ density: 0.25 }), moved, { now: 2, elapsed: 0.1, carried: 0 }, half);
    expect(puffs).toHaveLength(2 * PUFF_FLOATS);
    expect(carried).toBeCloseTo(0.5);
    expect(puffs[0]).toBeCloseTo(5);
    expect(puffs[3]).toBeCloseTo(1.9);
  });

  it('leaves none on a jump', () => {
    const jump = { from: [0, 0, 0], at: [3000, 0, 0], forward: [1, 0, 0] } as never;
    expect(puffsAlong(trail(), jump, { now: 0, elapsed: 0.1, carried: 0.9 }, half)).toEqual({ puffs: [], carried: 0 });
  });

  it('throws them along the way the file gives, turned with the missile', () => {
    const straight = thrown(trail({ toward: [0, 0, -1], angle: [0, 0] }), [1, 0, 0], half);
    expect(straight[0]).toBeCloseTo(-1);
    const wide = thrown(trail(), [1, 0, 0], () => 0.25);
    expect(Math.hypot(...wide)).toBeCloseTo(1);
  });
});

describe('wander', () => {
  it('is smooth and stays within its octaves', () => {
    for (let at = 0; at < 20; at += 0.01) {
      expect(Math.abs(wander(at + 0.01) - wander(at))).toBeLessThan(0.15);
      expect(Math.abs(wander(at))).toBeLessThan(2);
    }
  });
});
