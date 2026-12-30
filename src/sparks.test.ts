import { describe, expect, it } from 'vitest';
import {
  emittedIn,
  readSparks,
  rowAt,
  SPARK_FLOATS,
  sparkClock,
  sparkPlace,
  sparksEnd,
  sparkSource,
  type Spark,
} from './sparks.ts';
import { gun } from './testGuns.ts';
import { lookSeconds, readWeapon } from './weapon.ts';

const stored = (change: Record<string, unknown> = {}) => ({
  kind: 'gpu',
  rate: 10,
  slots: 20,
  life: [1, 2],
  at: [0, 0, 0],
  direction: [0, 0, 1],
  cone: [0, 1],
  radius: 1,
  speed: [1, 2],
  sizes: [1, 2, 3],
  variance: 0,
  colours: Array<number>(16).fill(1),
  exponent: 0.5,
  tile: 1,
  stretch: 0,
  drag: 0,
  gravity: 0,
  turbulence: [0, 1],
  place: [0, 0],
  rates: [[0, 10], [1, 0]],
  maps: ['atlas', 'noise'],
  ...change,
});
const half = () => 0.5;
const place = { axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as never, at: [1, 2, 3] as never, drift: [0, 0, 9] as never };

describe('readSparks', () => {
  it('keeps the whole ones, and none where a file has no such list', () => {
    const bad = [
      stored({ place: [1, 0] }),
      stored({ place: [0, 1] }),
      stored({ rates: [] }),
      stored({ rates: [[1, 1], [0, 1]] }),
      stored({ rates: [[0, -1]] }),
      stored({ most: 0 }),
      stored({ tints: [[0, 1]] }),
      stored({ maps: ['../x', 'noise'] }),
      null,
    ];
    expect(readSparks([stored(), ...bad], 1)).toEqual([stored()]);
    expect(readSparks(undefined, 1)).toEqual([]);
    expect(readSparks({}, 1)).toEqual([]);
  });

  it('is read with a weapon, which still fires where every one is malformed', () => {
    expect(readWeapon(gun())!.look.sparks).toBeUndefined();
    const { look } = gun();
    const own = (sparks: unknown) => readWeapon(gun({ look: { ...look, sparks: sparks as Spark[] } }))!;
    expect(own([stored()]).look.sparks).toHaveLength(1);
    expect(own([stored({ rates: 'x' })]).look.sparks).toEqual([]);
    expect(own('x').look.sparks).toEqual([]);
  });
});

describe('the rate of a spark', () => {
  it('runs in a line between its rows and is held past them', () => {
    const rows = [[0, 10], [1, 0]];
    expect([-1, 0, 0.25, 1, 5].map((at) => rowAt(rows, at)[1])).toEqual([10, 10, 7.5, 0, 0]);
  });

  it('adds up over a frame however short its flash is', () => {
    const flash = [[0, 0], [0.5, 0], [0.51, 1000], [0.52, 0]];
    expect(emittedIn(flash, 0.4, 0.6)).toBeCloseTo(10);
    expect(emittedIn(flash, 0.6, 0.7)).toBe(0);
    expect(emittedIn([[0, 10]], -1, 0.5)).toBeCloseTo(5);
  });

  it('lasts as long as one of its muzzle still emits', () => {
    const sparks = [
      { place: [0, 0], rates: [[0, 5], [0.8, 0], [2, 0]] },
      { place: [1, 0], rates: [[0, 5], [3, 0]] },
    ] as never;
    expect([0, 1, 2].map((stretch) => sparksEnd(sparks, stretch))).toEqual([0.8, 3, 0]);
    const [stretch] = gun().look.stretches;
    const look = { ...gun().look, kind: 'missile' as const, stretches: [stretch!, { ...stretch!, delay: 1 }] };
    expect(lookSeconds(look)).toBeCloseTo(1.1);
    expect(lookSeconds({ ...look, sparks })).toBeCloseTo(4);
  });
});

describe('sparkSource', () => {
  const steady = { rates: [[0, 100]], life: [1, 2] };

  it('leaves particles at the place as they are due, and carries the part of one', () => {
    const source = sparkSource(steady);
    const rows = source.emit(1, place, { now: 5, elapsed: 0.025 }, half);
    expect(rows).toHaveLength(2 * SPARK_FLOATS);
    expect(rows.slice(0, 3)).toEqual([1, 2, 3]);
    expect(rows[3]).toBeCloseTo(4.9875);
    expect(rows.slice(4, 7)).toEqual([1, 0, 0]);
    expect(rows.slice(8, 11)).toEqual([0, 0, 1]);
    expect(rows.slice(12, 15)).toEqual([0, 0, 9]);
    expect(source.emit(1, place, { now: 5, elapsed: 0.006 }, half)).toHaveLength(SPARK_FLOATS);
  });

  it('never has more alive than its system holds', () => {
    const source = sparkSource({ ...steady, most: 3 });
    const emit = (now: number) => source.emit(1, place, { now, elapsed: 0.1 }, half).length / SPARK_FLOATS;
    expect([emit(5), emit(5.1), emit(6.6)]).toEqual([3, 0, 3]);
  });
});

describe('where and when', () => {
  const { look } = gun();
  const beam = { start: [0, 1], stop: [2, 3] } as never;
  const shot = (change = {}, moment = {}) =>
    ({ weapon: gun({ look: { ...look, ...change } }), since: 0.5, ended: null, cycle: 0, to: [0, 0, 10], ...moment }) as never;

  it("runs by the stretch's own time, or by the beam's", () => {
    expect(sparkClock(shot(), 0.2)).toBe(0.2);
    expect(sparkClock(shot(), -0.2)).toBeNull();
    expect(sparkClock(shot({ kind: 'beam', loops: true, beam }), 0)).toBe(0.5);
    expect(sparkClock(shot({ kind: 'beam', loops: true, beam }, { ended: 0.25 }), 0)).toBe(2.25);
    expect(sparkClock(shot({ kind: 'beam', loops: true, beam: { start: [0, 1] } }, { ended: 0.25 }), 0)).toBeNull();
  });

  it('points along the tube of a launcher, and from any other muzzle to the target', () => {
    const fired = { from: [0, 0, 0], facing: [0, 1, 0] } as never;
    const ahead = (own: never, end: number) => sparkPlace(own, fired, end).axes[2].map((value) => Math.round(value) + 0);
    expect(ahead(shot({ kind: 'missile' }), 0)).toEqual([0, 1, 0]);
    expect(ahead(shot(), 0)).toEqual([0, 0, 1]);
    expect(ahead(shot(), 2)).toEqual([0, 0, -1]);
    expect(sparkPlace(shot(), fired, 2).at).toEqual([0, 0, 10]);
  });
});
