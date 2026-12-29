import { multiply } from './hologramEffects.mjs';
import { keyedTrack, moveRow, rigidOf, slerp } from './hologramMoves.mjs';
import { round4, round5 } from './hologramSkins.mjs';
import {
  add,
  MAX_SPINS,
  rotate,
  round6,
  scale,
  STANCE_CLIPS,
  subtract,
  unit,
  WARP_CLIPS,
} from './hologramSpins.mjs';
import { onShipFrame } from './hologramPointLights.mjs';

export const MOST_PARTS = 64;
const SHIFT_STEPS = 100000;
const HEAD = 6;
const TURN_KEY = 5;
const SHIFT_KEY = 4;
const SQUARE = 1e-3;
const ROWS = [0, 1, 2];
const AXES = [0, 1, 2];
const CARRY_GROUP = 5;
const CLIP_KEYS = new Set([...STANCE_CLIPS, ...WARP_CLIPS].map(({ key }) => key));

const linearOf = (frame) => ROWS.map((row) => frame.slice(row * 4, row * 4 + 3));

function inverse3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const cofactors = [
    [e * i - f * h, c * h - b * i, b * f - c * e],
    [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d],
  ];
  const volume = a * cofactors[0][0] + b * cofactors[1][0] + c * cofactors[2][0];
  return cofactors.map((row) => row.map((value) => value / volume));
}

export function frameInverse(frame) {
  const back = inverse3(linearOf(frame));
  const shift = [frame[12], frame[13], frame[14]];
  const moved = AXES.map(
    (axis) => -shift.reduce((sum, value, row) => sum + value * back[row][axis], 0),
  );
  return [...back.flatMap((row) => [...row, 0]), ...moved, 1];
}

export const frameKey = (frame) =>
  frame.map((value) => Math.round(value * 1e5) / 1e5 || 0).join(',');

function placedBy(frame, [x, y, z]) {
  return AXES.map(
    (axis) => x * frame[axis] + y * frame[4 + axis] + z * frame[8 + axis] + frame[12 + axis],
  );
}

function matrixOf({ rotation, position }) {
  const column = (axis) => rotate(rotation, axis);
  return [
    ...column([1, 0, 0]),
    0,
    ...column([0, 1, 0]),
    0,
    ...column([0, 0, 1]),
    0,
    ...position,
    1,
  ];
}

function trackOf(row, step) {
  const turns = Array.from({ length: row[5] }, (_, i) => {
    const at = HEAD + i * TURN_KEY;
    return [row[at], unit(row.slice(at + 1, at + 5))];
  });
  const shifts = [];
  for (let at = HEAD + row[5] * TURN_KEY; at < row.length; at += SHIFT_KEY)
    shifts.push([row[at], row.slice(at + 1, at + 4).map((value) => value * step)]);
  return {
    pivot: row.slice(0, 3),
    duration: row[3],
    steps: row[4],
    turns,
    shifts,
  };
}

function valueAt(keys, at, mix) {
  let key = 0;
  while (key + 1 < keys.length && keys[key + 1][0] <= at) key += 1;
  const next = keys[key + 1];
  if (!next) return keys[key][1];
  const span = next[0] - keys[key][0];
  return mix(keys[key][1], next[1], span > 0 ? Math.min(1, (at - keys[key][0]) / span) : 1);
}

const lerp = (from, to, share) => add(from, scale(subtract(to, from), share));

function derivedRow(row, step, frame, back, size) {
  const track = trackOf(row, step);
  const placings = [];
  for (let at = 0; at <= track.steps; at++) {
    const rotation = valueAt(track.turns, at, slerp);
    const shift = valueAt(track.shifts, at, lerp);
    const position = add(shift, subtract(track.pivot, rotate(rotation, track.pivot)));
    const moved = multiply(multiply(back, matrixOf({ rotation, position })), frame);
    const rigid = rigidOf(moved);
    if (!rigid || !squarely(moved)) return null;
    placings.push({ rotation: rigid.rotation, position: rigid.position });
  }
  const pivot = placedBy(frame, track.pivot);
  return moveRow(keyedTrack(placings, pivot, track.duration, size), step);
}

function squarely(matrix) {
  const axes = linearOf(matrix);
  return axes.every((a, i) =>
    axes.every(
      (b, j) =>
        i === j ||
        Math.abs(a.reduce((sum, value, k) => sum + value * b[k], 0)) <=
          SQUARE * Math.hypot(...a) * Math.hypot(...b),
    ),
  );
}

const volumeOf = ([[a, b, c], [d, e, f], [g, h, i]]) =>
  a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);

const turnedBy = ([[a, b, c], [d, e, f], [g, h, i]], [x, y, z]) => [
  x * a + y * d + z * g,
  x * b + y * e + z * h,
  x * c + y * f + z * i,
];

function carriedBy(carries, part, frame) {
  for (let at = 0; at + CARRY_GROUP <= carries.length; at += CARRY_GROUP) {
    if (carries[at] !== part) continue;
    const [x, y, z] = carries.slice(at + 1, at + 4);
    const axes = linearOf(frame);
    const axis = unit(turnedBy(axes, [x, y, z]));
    return [...axis, (volumeOf(axes) < 0 ? -1 : 1) * carries[at + 4]];
  }
  return null;
}

function evenly(frame) {
  const lengths = linearOf(frame).map((row) => Math.hypot(...row));
  return (
    lengths[0] > 0 &&
    lengths.every((length) => Math.abs(length - lengths[0]) <= SQUARE * lengths[0]) &&
    squarely(frame)
  );
}

export function derivedSpins(entry) {
  const made = new Map();
  let count = 0;
  const derive = (part, frame) => {
    const row = entry.bones[part - 1];
    if (!row || onShipFrame(frame)) return 0;
    const key = `${part}|${frameKey(frame)}`;
    if (made.has(key)) return made.get(key);
    made.set(key, 0);
    if (entry.bones.length >= MAX_SPINS || !evenly(frame)) return 0;
    const axes = linearOf(frame);
    entry.bones.push([
      ...placedBy(frame, row.slice(0, 3)).map(round4),
      ...unit(turnedBy(axes, row.slice(3, 6))).map(round5),
      round6((volumeOf(axes) < 0 ? -1 : 1) * row[6]),
    ]);
    count += 1;
    made.set(key, entry.bones.length);
    return entry.bones.length;
  };
  return { derive, count: () => count };
}

const clipKeys = (entry) => Object.keys(entry).filter((key) => CLIP_KEYS.has(key));

const shifted = (siege, past, by) => {
  const move = (part) => (part > past ? part + by : part);
  const runs = (values) => values.map((value, i) => (i % 2 === 0 ? move(value) : value));
  return {
    ...siege,
    bones: siege.bones.map(move),
    riders: siege.riders.map(move),
    ...Object.fromEntries(
      ['vertices', 'lights', 'cones', 'engines']
        .filter((key) => siege[key])
        .map((key) => [key, runs(siege[key])]),
    ),
    ...(siege.mounts
      ? {
          mounts: Object.fromEntries(
            Object.entries(siege.mounts).map(([prefix, rows]) => [
              prefix,
              rows.map(([group, part, ...rest]) => [group, move(part), ...rest]),
            ]),
          ),
        }
      : {}),
  };
};

export function derivedParts({ moves, stances = null, warp = null, siege = null }) {
  const step = moves.unit;
  const size = step * SHIFT_STEPS;
  const made = new Map();
  const list = [];
  const rowsOf = (entry, index, back, frame) => {
    const rows = {};
    for (const key of clipKeys(entry)) {
      const row = derivedRow(entry[key][index], step, frame, back, size);
      if (row === null) return null;
      rows[key] = row;
    }
    return rows;
  };
  const siegeClips = siege && Object.fromEntries(WARP_CLIPS.map(({ key }) => [key, siege[key]]));
  const sieged = () => {
    if (!siege) return null;
    const grown = shifted(siege, moves.bones.length, list.length);
    if (moves.bones.length + list.length + siege.from.length > MOST_PARTS) return null;
    return joined(grown, ({ siege: rows }) => rows, 'siegeRides');
  };
  const derive = (part, frame) => {
    if (!Number.isInteger(part) || part < 1 || part > moves.bones.length) return 0;
    if (onShipFrame(frame)) return 0;
    const key = `${part}|${frameKey(frame)}`;
    if (made.has(key)) return made.get(key);
    made.set(key, 0);
    if (moves.bones.length + list.length >= MOST_PARTS) return 0;
    const back = frameInverse(frame);
    if (!back.every(Number.isFinite)) return 0;
    const idle = derivedRow(moves.bones[part - 1], step, frame, back, size);
    const inStance = stances?.bones.indexOf(part) ?? -1;
    const inWarp = warp?.bones.indexOf(part) ?? -1;
    const inSiege = siege?.bones.indexOf(part) ?? -1;
    const stance = inStance >= 0 ? rowsOf(stances, inStance, back, frame) : null;
    const warped = inWarp >= 0 ? rowsOf(warp, inWarp, back, frame) : null;
    if (idle === null || (inStance >= 0 && stance === null) || (inWarp >= 0 && warped === null))
      return 0;
    const number = moves.bones.length + list.length + 1;
    list.push({
      siege: inSiege >= 0 ? rowsOf(siegeClips, inSiege, back, frame) : null,
      siegeRides: siege?.riders.includes(part) ?? false,
      part,
      idle,
      stance,
      warp: warped,
      rides: warp?.riders?.includes(part) ?? false,
      carry: carriedBy(moves.carries ?? [], part, frame),
    });
    made.set(key, number);
    return number;
  };
  const joined = (entry, pick, rides = 'rides') => {
    const held = list.map((item, i) => ({
      item,
      number: moves.bones.length + i + 1,
    }));
    const used = held.filter(({ item }) => pick(item) !== null);
    if (!entry || used.length === 0) return entry;
    return {
      ...entry,
      bones: [...entry.bones, ...used.map(({ number }) => number)],
      ...(entry.riders
        ? {
            riders: [
              ...entry.riders,
              ...used.filter(({ item }) => item[rides]).map((u) => u.number),
            ],
          }
        : {}),
      ...Object.fromEntries(
        clipKeys(entry).map((key) => [
          key,
          [...entry[key], ...used.map(({ item }) => pick(item)[key])],
        ]),
      ),
    };
  };
  const finish = () => {
    if (list.length === 0) return { moves, stances, warp, siege: sieged() };
    const carries = list.flatMap(({ carry }, i) =>
      carry ? [moves.bones.length + i + 1, ...carry] : [],
    );
    return {
      moves: {
        ...moves,
        bones: [...moves.bones, ...list.map(({ idle }) => idle)],
        ...(carries.length > 0 ? { carries: [...(moves.carries ?? []), ...carries] } : {}),
      },
      stances: joined(stances, ({ stance }) => stance),
      warp: joined(warp, ({ warp: warped }) => warped),
      siege: sieged(),
    };
  };
  return { derive, finish, count: () => list.length };
}
