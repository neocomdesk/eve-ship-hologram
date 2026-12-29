import { describe, expect, it } from 'vitest';
import { compose, IDENTITY, multiply } from './hologramEffects.mjs';
import { moveRow } from './hologramMoves.mjs';
import { derivedParts, derivedSpins, frameInverse } from './hologramDerived.mjs';
import { about, rotate } from './hologramSpins.mjs';
import { unpackMoves } from '../../src/moves.ts';
import { unpackClips } from '../../src/stances.ts';
import { placedVertices } from '../../src/pose.ts';

const UNIT = 0.00001;
const STRIDE = 8;
const SIZE = UNIT * 100000;

const rowOf = (pivot, duration, turns, shifts) =>
  moveRow(
    {
      pivot,
      duration,
      steps: turns.length > 1 || shifts.length > 1 ? Math.max(turns.length, shifts.length) - 1 : 0,
      turn: turns.map((turn, i) => [i, turn]),
      shift: shifts.map((shift, i) => [i, shift]),
    },
    UNIT,
  );

const swing = (angle) => about([0, 0, 1], angle);
const SWING = rowOf(
  [1, 2, 3],
  2,
  [swing(0), swing(0.5), swing(1)],
  [
    [0, 0, 0],
    [0.01, 0, 0],
    [0, 0.02, 0],
  ],
);
const STILL = rowOf([0, 0, 0], 0, [[0, 0, 0, 1]], [[0, 0, 0]]);

const mirrored = multiply(
  compose([-1, 1, 1], about([0, 1, 0], 0.4), [3, -2, 5]),
  compose([2, 2, 2], about([1, 0, 0], 0.3), [0, 1, 0]),
);
const offset = compose(undefined, about([0, 0, 1], 0.7), [4, 1, -2]);
const scaled = compose([0.5, 0.5, 0.5], undefined, [0, 0, 0]);

const apply = (frame, [x, y, z]) =>
  [0, 1, 2].map(
    (axis) => x * frame[axis] + y * frame[4 + axis] + z * frame[8 + axis] + frame[12 + axis],
  );
const POINTS = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [3, -2, 5],
  [-4, 6, 1],
];

function placedBy(entry, part, seconds, point) {
  const posed = unpackMoves(entry, 1, 0);
  posed.pose(seconds);
  const data = new Float32Array(STRIDE);
  data.set(point);
  const bones = Uint8Array.of(part);
  return Array.from(placedVertices({ ...posed, bones }, data, STRIDE).subarray(0, 3));
}

const entryOf = (...bones) => ({ unit: UNIT, bones, vertices: [1, 1] });

describe('derivedParts', () => {
  for (const [name, frame] of [
    ['mirrored', mirrored],
    ['offset', offset],
    ['scaled', scaled],
  ]) {
    it(`moves a part in the ${name} frame by F inverse, B, F at every instant`, () => {
      const derived = derivedParts({ moves: entryOf(SWING) });
      const part = derived.derive(1, frame);
      expect(part).toBe(2);
      const { moves } = derived.finish();
      expect(moves.bones).toHaveLength(2);
      const back = frameInverse(frame);
      for (const seconds of [0, 0.5, 1, 1.5, 2]) {
        for (const point of POINTS) {
          const inFrame = apply(back, point);
          const expected = apply(frame, placedBy(moves, 1, seconds, inFrame));
          const got = placedBy(moves, part, seconds, point);
          got.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis], 3));
        }
      }
    });
  }

  it('keeps a still row still', () => {
    const derived = derivedParts({ moves: entryOf(STILL) });
    expect(derived.derive(1, mirrored)).toBe(2);
    const { moves } = derived.finish();
    expect(moves.bones[1][3]).toBe(0);
    const point = [1, 2, 3];
    const got = placedBy(moves, 2, null, point);
    got.forEach((value, axis) => expect(value).toBeCloseTo(point[axis], 3));
  });

  it('reuses one part for the same part and frame, and adds one for another', () => {
    const derived = derivedParts({ moves: entryOf(SWING, STILL) });
    expect(derived.derive(1, mirrored)).toBe(3);
    expect(derived.derive(1, mirrored.slice())).toBe(3);
    expect(derived.derive(1, offset)).toBe(4);
    expect(derived.derive(2, mirrored)).toBe(5);
    expect(derived.finish().moves.bones).toHaveLength(5);
  });

  it('is no part for the identity frame, a missing part, or a frame that is not a turn and a scale', () => {
    const derived = derivedParts({ moves: entryOf(SWING) });
    expect(derived.derive(0, mirrored)).toBe(0);
    expect(derived.derive(2, mirrored)).toBe(0);
    expect(derived.derive(1, compose([1, 2, 3], undefined, [0, 0, 0]))).toBe(0);
    expect(derived.derive(1, IDENTITY)).toBe(0);
    expect(derived.finish().moves.bones).toHaveLength(1);
  });

  it('stops at the most parts a hull may carry', () => {
    const many = Array.from({ length: 63 }, () => SWING);
    const derived = derivedParts({ moves: entryOf(...many) });
    expect(derived.derive(1, mirrored)).toBe(64);
    expect(derived.derive(1, offset)).toBe(0);
  });

  it('adds a derived row to a stance and a warp that move its part, and to the riders', () => {
    const other = rowOf(
      [1, 2, 3],
      2,
      [swing(0), swing(-0.5)],
      [
        [0, 0, 0],
        [0.03, 0, 0],
      ],
    );
    const stances = {
      bones: [1],
      defense: [SWING],
      propulsion: [other],
    };
    const warp = {
      bones: [1],
      riders: [1],
      warp: [other],
      'rest>warp': [SWING],
    };
    const derived = derivedParts({
      moves: entryOf(SWING, STILL),
      stances,
      warp,
    });
    const part = derived.derive(1, mirrored);
    const idle = derived.derive(2, offset);
    const found = derived.finish();
    expect(found.stances.bones).toEqual([1, part]);
    expect(found.stances.defense).toHaveLength(2);
    expect(found.stances.propulsion).toHaveLength(2);
    expect(found.warp.bones).toEqual([1, part]);
    expect(found.warp.riders).toEqual([1, part]);
    expect(found.warp.warp[1]).not.toEqual(found.warp['rest>warp'][1]);
    expect(found.stances.bones).not.toContain(idle);
    expect(found.warp.bones).not.toContain(idle);
    const back = frameInverse(mirrored);
    const rows = found.moves.bones.slice();
    rows[0] = found.stances.propulsion[0];
    rows[part - 1] = found.stances.propulsion[1];
    const posed = { ...found.moves, bones: rows };
    const point = [2, -1, 4];
    const expected = apply(mirrored, placedBy(posed, 1, 1, apply(back, point)));
    placedBy(posed, part, 1, point).forEach((value, axis) =>
      expect(value).toBeCloseTo(expected[axis], 2),
    );
  });

  it('turns a carried part about the axis the frame carries it to, backwards for a mirror', () => {
    const carries = [1, 0, 0, 1, 12.5];
    const derived = derivedParts({ moves: { ...entryOf(SWING), carries } });
    derived.derive(1, mirrored);
    derived.derive(1, offset);
    const found = derived.finish().moves.carries;
    expect(found.slice(0, 5)).toEqual(carries);
    const linear = (frame) => {
      const origin = apply(frame, [0, 0, 0]);
      const moved = apply(frame, [0, 0, 1]).map((value, axis) => value - origin[axis]);
      const length = Math.hypot(...moved);
      return moved.map((value) => value / length);
    };
    expect(found[5]).toBe(2);
    linear(mirrored).forEach((value, axis) => expect(found[6 + axis]).toBeCloseTo(value, 4));
    expect(found[9]).toBeCloseTo(-12.5, 4);
    expect(found[10]).toBe(3);
    linear(offset).forEach((value, axis) => expect(found[11 + axis]).toBeCloseTo(value, 4));
    expect(found[14]).toBeCloseTo(12.5, 4);
  });

  it('hands back the entries as they were when nothing was derived', () => {
    const moves = entryOf(SWING);
    const stances = { bones: [1], defense: [SWING] };
    const found = derivedParts({ moves, stances, warp: null }).finish();
    expect(found.moves).toBe(moves);
    expect(found.stances).toBe(stances);
    expect(found.warp).toBeNull();
  });

  it('gives rows the viewer accepts as a stance clip set', () => {
    const stances = { bones: [1], defense: [SWING] };
    const derived = derivedParts({ moves: entryOf(SWING), stances });
    derived.derive(1, mirrored);
    const found = derived.finish();
    const clips = unpackClips(found.stances, ['defense'], found.moves, 1, 0, {
      cones: 0,
      engines: 0,
    });
    expect(clips).not.toBeNull();
  });
});

describe('derivedSpins', () => {
  const SPIN = [1, 2, 3, 0, 0, 1, 0.5];
  const placedPoint = (point, frame) =>
    [0, 1, 2].map(
      (axis) =>
        point[0] * frame[axis] +
        point[1] * frame[4 + axis] +
        point[2] * frame[8 + axis] +
        frame[12 + axis],
    );
  const turnedAbout = (point, [x, y, z, ax, ay, az, rate]) => {
    const pivot = [x, y, z];
    const near = point.map((value, axis) => value - pivot[axis]);
    return rotate(about([ax, ay, az], rate), near).map((value, axis) => value + pivot[axis]);
  };

  it('turns a node off the ship frame as its bone turns it in its own frame', () => {
    for (const frame of [mirrored, compose([2, 2, 2], about([1, 0, 0], 0.7), [0, 4, -5])]) {
      const entry = { bones: [SPIN] };
      const deriver = derivedSpins(entry);
      expect(deriver.derive(1, frame)).toBe(2);
      expect(deriver.derive(1, frame)).toBe(2);
      expect(deriver.count()).toBe(1);
      const local = [0.3, -1, 2];
      const expected = placedPoint(turnedAbout(local, SPIN), frame);
      const found = turnedAbout(placedPoint(local, frame), entry.bones[1]);
      found.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis], 3));
    }
  });

  it('gives no part for a frame that shears or stretches, a part it lacks, or past the most', () => {
    const entry = { bones: [SPIN] };
    const deriver = derivedSpins(entry);
    expect(deriver.derive(1, compose([1, 2, 1], undefined, [0, 0, 1]))).toBe(0);
    expect(deriver.derive(2, mirrored)).toBe(0);
    expect(deriver.derive(1, IDENTITY)).toBe(0);
    expect(entry.bones).toHaveLength(1);
    const full = { bones: Array.from({ length: 16 }, () => SPIN) };
    expect(derivedSpins(full).derive(1, mirrored)).toBe(0);
  });
});
