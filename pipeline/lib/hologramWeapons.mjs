import { ALPHA_MAP } from './hologramEffectLayers.mjs';
import { parseEffectParts, PARTICLE_CLASSES } from './hologramEffectFile.mjs';
import { keysOf, slerp } from './hologramMoves.mjs';
import { angleBetween, compose, inverse, sampleCount, SPIN_FIT } from './hologramSpins.mjs';
import { round4, round5, runLengths } from './hologramSkins.mjs';
import { add, scale, subtract } from './hologramVectors.mjs';
import {
  AIM_ROLES,
  isWeaponKind,
  WEAPON_CONSTANTS,
  weaponMaps,
} from '../../src/weaponKinds.ts';

const GUN_GROUPS = [53, 55, 74, 1986, 4060];
export const TOOL_GROUPS = {
  mining: [54, 464, 483, 737, 2004, 4138],
  remoteRepair: [2018],
  tractorBeam: [650],
  salvager: [1122],
  missiles: [506, 507, 508, 509, 510, 511, 524, 771, 1245, 1673, 1674, 4807],
};
const RATE_OF_FIRE = 51;
const MOST_MUZZLES = 12;
export const MOST_PARTS = 20;

const SET_CLASS = {
  name: 'string',
  ambientEffect: 'object',
  turretMovementObserver: 'object',
  playMovementSound: 'bool',
  idleToTargetingMovementAudioEvent: 'wstring',
  targetingToIdleMovementAudioEvent: 'wstring',
  maxTrackingTime: 'float',
  updatePitchPose: 'bool',
  state: 'uint',
  boundingSphere: 4,
  bottomClipHeight: 'float',
  useDynamicBounds: 'bool',
  locatorName: 'string',
  turretEffect: 'object',
  geometryResPath: 'string',
  useRandomFiringDelay: 'bool',
  maxCyclingFirePos: 'uint',
  cyclingFireGroupCount: 'uint',
  sysBoneHeight: 'float',
  sysBonePitchFactor: 'float',
  sysBonePitchOffset: 'float',
  sysBonePitchMin: 'float',
  sysBonePitchMax: 'float',
  sysBonePitch01Factor: 'float',
  sysBonePitch01Offset: 'float',
  sysBonePitch02Factor: 'float',
  sysBonePitch02Offset: 'float',
  sysBonePitch03Factor: 'float',
  sysBonePitch03Offset: 'float',
  firingEffectResPath: 'string',
  useLowLodFiringTransform: 'bool',
  lowLodFiringEffectScale: 3,
  lowLodFiringEffectRotation: 4,
  lowLodFiringEffectTranslation: 3,
  laserMissBehaviour: 'bool',
  projectileMissBehaviour: 'bool',
  impactSize: 'float',
  impactBehaviour: 'uint',
  chooseRandomLocator: 'bool',
  randomizeExplosionRotation: 'bool',
};

const delayNames = Array.from({ length: MOST_MUZZLES }, (_, i) => `firingDelay${i + 1}`);

export const FIRING_CLASSES = {
  ...PARTICLE_CLASSES,
  EveTurretFiringFX: {
    name: 'string',
    display: 'bool',
    useMuzzleTransform: 'bool',
    firingDurationOverride: 'float',
    firingPeakTime: 'float',
    isLoopFiring: 'bool',
    boneName: 'string',
    ...Object.fromEntries(delayNames.map((name) => [name, 'float'])),
    stretch: 'list',
    scaleEffectTarget: 'bool',
    minRadius: 'float',
    maxRadius: 'float',
    minScale: 'float',
    maxScale: 'float',
    startCurveSet: 'object',
    stopCurveSet: 'object',
    sourceObserver: 'object',
    destinationObserver: 'object',
  },
  EveStretch2: {
    name: 'string',
    effect: 'object',
    quadCount: 'uint',
    start: 'object',
    loop: 'object',
    end: 'object',
    sourceLight: 'object',
    destinationLight: 'object',
    sourceEmitter: 'object',
    destinationEmitter: 'object',
    sourceObserver: 'object',
    destinationObserver: 'object',
    boundingRadius: 'float',
  },
  Tr2CurveConstant: { name: 'string', value: 4 },
};

export function parseWeaponSet(bytes) {
  const set = parseEffectParts(bytes, { ...PARTICLE_CLASSES, EveTurretSet: SET_CLASS });
  if (set?.unread || typeof set?.firingEffectResPath !== 'string') return null;
  const given = (name, usual) => round5(set[name] ?? usual);
  const arm = (n) => [given(`sysBonePitch0${n}Factor`, 1), given(`sysBonePitch0${n}Offset`, 0)];
  return {
    effect: set.firingEffectResPath.toLowerCase().replace(/\.red$/, '.black'),
    aim: {
      height: given('sysBoneHeight', 1),
      pitch: [
        given('sysBonePitchFactor', 1),
        given('sysBonePitchOffset', 0),
        given('sysBonePitchMin', 0),
        given('sysBonePitchMax', 90),
      ],
      arms: [arm(1), arm(2), arm(3)],
    },
    tracking: given('maxTrackingTime', 1),
    random: set.useRandomFiringDelay ?? true,
    cycle: [set.maxCyclingFirePos ?? 1, set.cyclingFireGroupCount ?? 1],
  };
}

export const parseFiringEffect = (bytes) => parseEffectParts(bytes, FIRING_CLASSES);

export const four = (value) => {
  const row = [value ?? 0].flat();
  return [0, 1, 2, 3].map((i) => round5(row[i] ?? 0));
};

const curveKeys = ({ keys = [], timeOffset = 0, timeScale = 1 }) =>
  keys.map((key) =>
    [
      (key.time + timeOffset) * timeScale,
      key.value,
      (key.leftTangent ?? 0) / timeScale,
      (key.rightTangent ?? 0) / timeScale,
      key.interpolation ?? 0,
    ].map(round5)
  );

function curveOf(source) {
  if (source.class === 'Tr2CurveScalar') return { keys: [curveKeys(source)] };
  if (source.class === 'Tr2CurveConstant') return { value: four(source.value) };
  if (source.class === 'Tr2CurveColor')
    return { keys: ['r', 'g', 'b', 'a'].map((channel) => curveKeys(source[channel] ?? {})) };
  return null;
}

const COLUMNS = ['x', 'y', 'z', 'w'];

export function bindingsOf(loop, stretches, names) {
  const bound = [];
  for (const { sourceObject, sourceAttribute, destinationObject, ...rest } of loop?.bindings ?? []) {
    const curve = sourceObject && curveOf(sourceObject);
    if (!curve || !destinationObject || !/^currentValue(\.x)?$/.test(sourceAttribute)) continue;
    const size = round5(rest.scale ?? 1);
    const [name, column] = (rest.destinationAttribute ?? '').split('.');
    stretches.forEach(({ effect, sourceLight }, at) => {
      if (destinationObject === sourceLight && ['brightness', 'color'].includes(name)) {
        bound.push({ at, to: name, scale: size, ...curve });
        return;
      }
      if (!(effect.parameters ?? []).includes(destinationObject) || name !== 'value') return;
      const constant = names.indexOf(destinationObject.name);
      if (constant < 0) return;
      const single = sourceAttribute.endsWith('.x') && !column;
      bound.push({
        at,
        to: constant,
        ...(column ? { column: COLUMNS.indexOf(column) } : {}),
        ...(single ? { column: -1 } : {}),
        scale: size,
        ...curve,
      });
    });
  }
  return bound;
}

const lightOf = (light) => ({
  at: four(light.position).slice(0, 3),
  radius: round4(light.radius ?? 0),
  ...(light.innerRadius > 0 && light.radius > 0 ? { inner: round4(light.innerRadius / light.radius) } : {}),
  color: four(light.color ?? [1, 1, 1, 1]).slice(0, 3),
  brightness: round5(light.brightness ?? 1),
  noise: [light.noiseAmplitude ?? 0, light.noiseFrequency ?? 0, light.noiseOctaves ?? 0].map(round4),
});

export function firingLook(effect) {
  const stretches = effect?.stretch ?? [];
  const [first] = stretches;
  const kindOf = (stretch) =>
    stretch.effect?.effectFilePath
      ?.split('/')
      .at(-1)
      .replace(/\.fx$/, '');
  const kind = first && kindOf(first);
  if (!isWeaponKind(kind)) return null;
  if (stretches.length > MOST_MUZZLES || stretches.some((stretch) => kindOf(stretch) !== kind))
    return null;
  const names = WEAPON_CONSTANTS[kind];
  const valuesOf = ({ effect: { constParameters = [], parameters = [] } }) => {
    const known = new Map([...constParameters, ...parameters].map(({ name, value }) => [name, value]));
    return names.map((name) => four(known.get(name)));
  };
  const maps = new Map((first.effect.resources ?? []).map((map) => [map.name, map.resourcePath]));
  const files = weaponMaps(kind).map((name) => maps.get(name)?.toLowerCase());
  if (files.some((file) => typeof file !== 'string')) return null;
  if (kind === 'atomic') files[0] += ALPHA_MAP;
  return {
    kind,
    loops: effect.isLoopFiring ?? false,
    ...(effect.firingDurationOverride > 0
      ? { duration: round4(effect.firingDurationOverride) }
      : {}),
    maps: files,
    stretches: stretches.map((stretch, i) => ({
      delay: round4(effect[delayNames[i]] ?? 0),
      quads: stretch.quadCount ?? 1,
      constants: valuesOf(stretch),
      ...(stretch.sourceLight && !stretch.sourceLight.unread
        ? { light: lightOf(stretch.sourceLight) }
        : {}),
      curves: bindingsOf(stretch.loop, stretches, names).map(({ at, ...curve }) => ({
        ...curve,
        ...(at === i ? {} : { at }),
      })),
    })),
  };
}

const R32F = 114;
const DDS_HEADER = 128;

export function floatRow(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'DDS ' || bytes.readUInt32LE(84) !== R32F) return null;
  const [height, width] = [bytes.readUInt32LE(12), bytes.readUInt32LE(16)];
  if (height !== 1 || bytes.length < DDS_HEADER + width * 4)
    throw new Error('a falloff that is not one row of floats');
  return Array.from({ length: width }, (_, i) =>
    Number(bytes.readFloatLE(DDS_HEADER + i * 4).toPrecision(4))
  );
}

const ROLES = [
  [/^Sys_Rotation_Arm(01|02)?$/, () => AIM_ROLES.yaw],
  [/^Sys_CounterRotation$/, () => AIM_ROLES.counter],
  [/^Sys_Pitch_Barrel[12]?$/, () => AIM_ROLES.pitch],
  [/^Sys_Height$/, () => AIM_ROLES.height],
  [/^Sys_Pitch_Arm0([1-6])$/, ([, n]) => AIM_ROLES.arm + Number(n)],
];
const MUZZLE = /^Pos_Fire(\d\d)$/;

function roleOf(name) {
  for (const [pattern, role] of ROLES) {
    const match = pattern.exec(name);
    if (match) return role(match);
  }
  return 0;
}

const placingRow = ({ rotation, position, size = 1 }) => [
  ...rotation.map(round5),
  ...position.map(round5),
  ...(size === 1 ? [] : [round5(size)]),
];

function clipOf(poses, bones, kept, sizes, duration) {
  const count = sampleCount(duration);
  const tracks = [];
  kept.forEach((index, i) => {
    const locals = Array.from({ length: count + 1 }, (_, step) =>
      poses.local(bones[index], (duration * step) / count)
    );
    if (locals.some((local) => Math.abs(local.size - sizes[i]) > 0.001))
      throw new Error(`${bones[index].name} changes size`);
    const turns = locals.map((local) => local.rotation);
    const shifts = locals.map((local) => local.position);
    const lerp = (from, to, share) => add(from, scale(subtract(to, from), share));
    const apart = (a, b) => Math.hypot(...subtract(a, b));
    const turnKeys = keysOf(turns, slerp, angleBetween, SPIN_FIT.angle / 2);
    const shiftKeys = keysOf(shifts, lerp, apart, 0.004);
    tracks[i] = [
      turnKeys.map((key) => [key, ...turns[key].map(round5)]),
      shiftKeys.map((key) => [key, ...shifts[key].map(round4)]),
    ];
  });
  return { duration: round4(duration), steps: count, tracks };
}

export function weaponRig({ bones, bindings, vertices, posesOf, active, fires }) {
  const muzzles = bones
    .map(({ name }, index) => ({ index, number: Number(MUZZLE.exec(name)?.[1] ?? 0) }))
    .filter(({ number }) => number > 0)
    .sort((a, b) => a.number - b.number)
    .map(({ index }) => index);
  if (muzzles.length === 0) throw new Error('it has no muzzle');
  const bound = bindings.map((name) => {
    const index = bones.findIndex((bone) => bone.name === name);
    if (index < 0) throw new Error(`no bone called ${name}`);
    return index;
  });
  if (bound.length > MOST_PARTS) throw new Error(`${bound.length} parts, more than ${MOST_PARTS}`);
  const wanted = new Set();
  for (const bone of [...bound, ...muzzles])
    for (let i = bone; i >= 0; i = bones[i].parent) wanted.add(i);
  const kept = [...wanted].sort((a, b) => a - b);
  const numberOf = new Map(kept.map((index, i) => [index, i]));
  const rest = posesOf(null);
  const world = (index) => rest.bind(rest.chainOf(index));
  const settled = posesOf(active);
  const sizes = kept.map((index) => settled.local(bones[index], 0).size);
  return {
    bones: kept.map((index, i) => [
      numberOf.get(bones[index].parent) ?? -1,
      roleOf(bones[index].name),
      round5(sizes[i]),
    ]),
    parts: bound.map((index) => [numberOf.get(index), ...placingRow(inverse(world(index)))]),
    vertices: runLengths(Array.from(vertices, (binding) => binding + 1)),
    muzzles: muzzles.map((index) => numberOf.get(index)),
    active: clipOf(settled, bones, kept, sizes, active.duration),
    fires: fires.map((fire) => clipOf(posesOf(fire), bones, kept, sizes, fire.duration)),
  };
}

export function rigPlacings(rig, clip, step) {
  const at = (keys) => (keys.findLast(([key]) => key <= step) ?? keys[0]).slice(1);
  const worlds = [];
  rig.bones.forEach(([parent, , size], i) => {
    const [turns, shifts] = clip.tracks[i];
    const local = { rotation: at(turns), position: at(shifts), size };
    worlds.push(parent < 0 ? local : compose(worlds[parent], local));
  });
  return rig.parts.map(([bone, ...row]) =>
    compose(worlds[bone], {
      rotation: row.slice(0, 4),
      position: row.slice(4, 7),
      size: row[7] ?? 1,
    })
  );
}

export const attribute = (dogma, typeId, wanted) =>
  (dogma.get(typeId)?.dogmaAttributes ?? []).find(({ attributeID }) => attributeID === wanted)
    ?.value;

export const isGun = ({ types }, typeId) => GUN_GROUPS.includes(types.get(typeId)?.groupID);

export const toolKind = ({ types }, typeId) =>
  Object.keys(TOOL_GROUPS).find((kind) => TOOL_GROUPS[kind].includes(types.get(typeId)?.groupID));

export function firingCycles({ types, dogma }, typeIds) {
  const cycles = {};
  for (const id of typeIds) {
    const cycle = attribute(dogma, id, RATE_OF_FIRE);
    const shoots = isGun({ types }, id) || toolKind({ types }, id) === 'missiles';
    if (shoots && cycle > 0) cycles[id] = round4(cycle / 1000);
  }
  return cycles;
}
