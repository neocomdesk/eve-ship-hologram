import { boosterTriangles, detailedMesh, hullFrame } from './boosters.mjs';
import {
  controllerLoops,
  decodeCurve,
  LAYER_MASK,
  NO_TURNING_PARTS,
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
  movingParts,
  NO_MOVING_PARTS,
  rigidOf,
} from './lib/hologramMoves.mjs';
import { locatorPart } from './lib/hologramTurrets.mjs';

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

function readLoop(animations, name) {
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
    const played = { base: null, layer: null, stance: false, warp: false, missing: [] };
    for (const path of paths) {
      if (!known.has(path)) known.set(path, loopsOf(path));
      const loops = await known.get(path);
      if (loops === null) played.missing.push(path);
      played.base ??= loops?.base ?? null;
      played.layer ??= loops?.layer ?? null;
      played.stance ||= loops?.stance ?? false;
      played.warp ||= loops?.warp ?? false;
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
  if (!hull.isSkinned || (!played.base && !played.layer))
    return { ...NO_TURNING_PARTS, ...NO_MOVES, states: [] };
  const animations = file().get('Animations') ?? [];
  const base = played.base ? readLoop(animations, played.base) : null;
  const layer = played.layer ? readLoop(animations, played.layer) : null;
  const stances = played.stance ? STANCE_CLIPS.map(({ name }) => readLoop(animations, name)) : [];
  const warps = played.warp
    ? warpClips.map(({ names }) => names.map((name) => readLoop(animations, name)).find(Boolean))
    : [];
  if (!base && !layer) return { ...NO_TURNING_PARTS, ...NO_MOVES, states: [] };
  const bones = file()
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
    states,
    flownStates: flown,
    boneParts: numbers ? bindingParts(bones, parts.bindings, numbers) : undefined,
    partOf: numbers ? (name) => locatorPart(bones, numbers, name) : undefined,
  };
}
