import { boosterTriangles, detailedMesh, hullFrame } from './boosters.mjs';
import {
  controllerLoops,
  decodeCurve,
  LAYER_MASK,
  NO_TURNING_PARTS,
  SIEGE_CLIPS,
  STANCE_CLIPS,
  STANCE_MASK,
  turningParts,
  WARP_CLIPS,
  withLampRides,
} from './lib/hologramSpins.mjs';
import {
  bindingParts,
  bindingStates,
  flownStates,
  MAX_MOVES,
  movingParts,
  NO_MOVING_PARTS,
  rigidOf,
} from './lib/hologramMoves.mjs';
import { locatorPart } from './lib/hologramTurrets.mjs';
import { expandRuns, siegeEntry } from './lib/hologramSiege.mjs';

const HEADER = 'CurveDataHeader_';
const STILL_SCALES = new Set(['DaIdentity', 'DaConstant32f']);
const MASK = 'TrackMask';
const NO_MOVES = { moves: NO_MOVING_PARTS };

function otherMask(data) {
  return (data?.names() ?? []).some(
    (name) =>
      name.startsWith(MASK) &&
      name !== LAYER_MASK &&
      name !== STANCE_MASK &&
      (data.get(name)?.[0] ?? 0) !== 0
  );
}

const plain = (value) =>
  typeof value[0] === 'number' ? value : value.map((item) => item.get(item.names()[0])[0]);

function rawCurve(curve) {
  const data = curve.get('CurveData');
  if (!data) throw new Error('an animation curve has no data');
  const header = data.names().find((name) => name.startsWith(HEADER));
  const raw = { format: header.slice(HEADER.length), degree: data.get(header).get('Degree')[0] };
  for (const name of data.names()) if (name !== header) raw[name] = plain(data.get(name));
  return raw;
}

export function readLoop(animations, name) {
  const animation = animations.find((candidate) => candidate.get('Name') === name);
  if (!animation) return null;
  const tracks = new Map();
  for (const group of animation.get('TrackGroups')) {
    for (const track of group.get('TransformTracks')) {
      const scale = track.get('ScaleShearCurve').get('CurveData');
      const scaleFormat = scale?.names().find((member) => member.startsWith(HEADER));
      let size;
      tracks.set(track.get('Name'), {
        orientation: decodeCurve(rawCurve(track.get('OrientationCurve'))),
        position: decodeCurve(rawCurve(track.get('PositionCurve'))),
        scaled: !STILL_SCALES.has(scaleFormat?.slice(HEADER.length)),
        size: () => (size ??= decodeCurve(rawCurve(track.get('ScaleShearCurve')))),
      });
    }
  }
  return { duration: animation.get('Duration')[0], tracks };
}

export function createLoopReader(open, exists) {
  const known = new Map();
  const loopsOf = async (path) => {
    const file = path.replace(/\.red$/i, '.black');
    return exists(file) ? controllerLoops(await open(file)) : null;
  };
  return async function playedLoops(paths) {
    const played = {
      base: null,
      layer: null,
      stance: false,
      warp: false,
      siege: false,
      missing: [],
    };
    for (const path of paths) {
      if (!known.has(path)) known.set(path, loopsOf(path));
      const loops = await known.get(path);
      if (loops === null) played.missing.push(path);
      played.base ??= loops?.base ?? null;
      played.layer ??= loops?.layer ?? null;
      played.stance ||= loops?.stance ?? false;
      played.warp ||= loops?.warp ?? false;
      played.siege ||= loops?.siege ?? false;
    }
    return played;
  };
}

function engineBindings(engines, hull, detailed) {
  const corners = [...new Set(boosterTriangles(hull, detailed).flat())];
  if (corners.length === 0) return engines.map(() => null);
  const vertices = detailed.get('PrimaryVertexData').get('Vertices');
  const { centre, size } = hullFrame(hull);
  return engines.map((engine) => {
    const at = [0, 1, 2].map((axis) => engine[axis] * size + centre[axis]);
    let nearest = corners[0];
    let apart = Infinity;
    for (const corner of corners) {
      const distance = Math.hypot(
        ...vertices[corner].get('Position').map((value, axis) => value - at[axis])
      );
      if (distance < apart) [nearest, apart] = [corner, distance];
    }
    return vertices[nearest].get('BoneIndices')[0];
  });
}

function readSiege(parts, loops, moves, turning, ownLights, riders) {
  if (!moves && turning.entry) return { problem: 'its turning parts are kept as spins' };
  const cones = parts.attached.length;
  const found = movingParts({
    ...parts,
    stances: [],
    warps: loops,
    riding: true,
    takesEitherBone: true,
    riders,
    riderCones: cones,
  });
  if (!found.warp) {
    const left = found.notes.find((note) => note.startsWith('its warp pose is left out'));
    const why = found.problem ?? found.refused ?? left?.slice(left.indexOf('(') + 1, -1);
    return why ? { problem: why } : null;
  }
  const { length } = parts.bones;
  const count = moves?.entry.bones.length ?? 0;
  const numbers = moves?.numbers ?? [];
  const shown = expandRuns(found.entry.vertices);
  const items = (vertices, list) => {
    const followers = (from, count) =>
      Array.from({ length: count }, (_, i) => list[from + i] ?? 0);
    const ridden = length + parts.lights.length;
    return {
      vertices,
      bones: followers(0, length),
      lights: followers(length, ownLights),
      cones: followers(ridden, cones),
      engines: followers(ridden + cones, riders.length - cones),
    };
  };
  const entry = siegeEntry({
    released: items(
      moves ? expandRuns(moves.entry.vertices) : new Array(shown.length).fill(0),
      numbers.slice(0, length + parts.lights.length)
    ),
    found: items(shown, found.numbers),
    count,
    siege: found.warp,
  });
  const held = found.notes.filter((note) => note.includes('held at the idle pose'));
  if (!entry) return null;
  if (count + entry.from.length > MAX_MOVES)
    return { problem: `more than ${MAX_MOVES} moving parts` };
  const { parts: numbered, ...kept } = entry;
  return {
    entry: { unit: found.entry.unit, ...kept },
    partOf: (name) => locatorPart(parts.bones, numbered, name),
    notes: held,
  };
}

export function readBones(file) {
  return file
    .get('Skeletons')[0]
    .get('Bones')
    .map((bone) => {
      const { position, orientation, scaleShear } = bone.get('Transform');
      return {
        name: bone.get('Name'),
        parent: bone.get('ParentIndex')[0],
        position,
        orientation,
        scaleShear,
        layered: (bone.get('ExtendedData')?.get(LAYER_MASK)?.[0] ?? 0) !== 0,
        stanced: (bone.get('ExtendedData')?.get(STANCE_MASK)?.[0] ?? 0) !== 0,
        masked: otherMask(bone.get('ExtendedData')),
        placed: rigidOf(bone.get('InverseWorldTransform') ?? null),
      };
    });
}

export function readSpins({
  file,
  hull,
  played,
  mesh,
  shown,
  attached = [],
  lights = [],
  otherLights = [],
  planes = [],
  engines = [],
  warpClips = WARP_CLIPS,
}) {
  const unmoving = { ...NO_TURNING_PARTS, ...NO_MOVES, states: [] };
  if (!hull.isSkinned || (!played.base && !played.layer && !played.siege)) return unmoving;
  const animations = file().get('Animations') ?? [];
  const base = played.base ? readLoop(animations, played.base) : null;
  const layer = played.layer ? readLoop(animations, played.layer) : null;
  const stances = played.stance ? STANCE_CLIPS.map(({ name }) => readLoop(animations, name)) : [];
  const warps = played.warp
    ? warpClips.map(({ names }) => names.map((name) => readLoop(animations, name)).find(Boolean))
    : [];
  const sieges = played.siege
    ? SIEGE_CLIPS.map(({ names }) => names.map((name) => readLoop(animations, name)).find(Boolean))
    : [];
  const sieged = sieges.length > 0 && sieges.every(Boolean);
  if (!base && !layer && !sieged) return unmoving;
  const bones = readBones(file());
  const detailed = detailedMesh(file().get('Meshes'));
  const stanced = stances.length > 0 && stances.every(Boolean);
  const parts = {
    bones,
    bindings: detailed.get('BoneBindings').map((binding) => binding.get('BoneName')),
    vertexBindings: detailed
      .get('PrimaryVertexData')
      .get('Vertices')
      .map((vertex) => vertex.get('BoneIndices')[0]),
    engineVertices: boosterTriangles(hull, detailed).flat(),
    mesh,
    shown,
    base,
    layer,
    stances: stanced ? stances : [],
    warps: warps.every(Boolean) ? warps : [],
    riders: stanced ? [...attached, ...engineBindings(engines, hull, detailed)] : [],
    riderCones: stanced ? attached.length : 0,
    attached,
    lights: [...lights, ...otherLights],
    planes,
  };
  const siegeOf = (moves, turning) => {
    if (!sieged) return null;
    const riders = [...attached, ...engineBindings(engines, hull, detailed)];
    return readSiege(parts, sieges, moves, turning, lights.length, riders);
  };
  if (!base && !layer) return { ...unmoving, siege: siegeOf(null, NO_TURNING_PARTS) };
  let states;
  let flown;
  const moves = movingParts(parts);
  try {
    states = bindingStates({ ...parts, warps: [], size: mesh.size });
    flown = flownStates(parts, mesh.size, states, moves);
  } catch {
    states = undefined;
    flown = undefined;
  }
  const everyBinding = parts.bindings.map((_, i) => i);
  const carrying = turningParts({ ...parts, planes: everyBinding });
  const turning = carrying.entry ? carrying : turningParts(parts);
  const numbers = moves.entry ? moves.numbers : turning.entry ? turning.numbers : null;
  const ridden = (found) => withLampRides(found, bones.length, parts.lights, lights.length);
  return {
    ...ridden(turning),
    moves: ridden(moves),
    siege: siegeOf(moves.entry ? moves : null, turning),
    states,
    flownStates: flown,
    boneParts: numbers ? bindingParts(bones, parts.bindings, numbers) : undefined,
    partOf: numbers ? (name) => locatorPart(bones, numbers, name) : undefined,
  };
}
