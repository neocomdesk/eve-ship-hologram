import { MESH_AREAS, PARTICLE_CLASSES, parseFirst } from './hologramEffectFile.mjs';
import { evaluate } from './hologramExpression.mjs';
import { localOf, ridden, rideOf } from './hologramPointLights.mjs';
import { everLit, layerPulse, markPulses } from './hologramPulses.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const SHADERS = 'res:/graphics/effect/managed/space/specialfx/';
const UBER = `${SHADERS}ubershader.fx`;
export const INSTANCED = `${SHADERS}ubershaderinstanced.fx`;
const TWO_SIDED = `${SHADERS}ubershadertwosided.fx`;
export const FLARE = `${SHADERS}flarequad.fx`;
const CARD = `${SHADERS}lensflares/flare.fx`;
const PLAIN = `${SHADERS}texturecolor.fx`;
const WHITE = 'res:/texture/global/white.dds';
const BILLBOARD = 'EveChildModifierBillboard2D';
const EVEN_LIGHT = [0, 1, 0];
const THIRD_MAP_LEVEL = 0.5;
const FACING = 'EveChildModifierCameraOrientedRotationConstrained';
const FACES_EYE = 'EveChildModifierBillboard3D';
const HALO = 'EveChildModifierHalo';
const UNDER_HALO = `under the modifier ${HALO}`;
const UPRIGHT_SLACK = 0.01;
const ON_ITS_AXIS = 1;
const TO_EYE = 2;
const TURNS = { [FACING]: ON_ITS_AXIS, [FACES_EYE]: TO_EYE };
const INHERITS = 'EveChildInheritProperties';
export const SMART_LIGHT_SET = 'EveChildSmartLightSet';
export const hidden = (node) =>
  node.display === false || (typeof node.display === 'number' && !(node.display > 0));
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const DEFAULTS = {
  scaling: [1, 1, 1],
  translation: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  color: [1, 1, 1, 1],
  value: [0, 0, 0, 0],
};
const UBER_DEFAULTS = {
  DiffuseColor: [0.8, 0.8, 0.8, 1],
  FresnelFactors: [1, 1, 0, 0],
  TextureScroll1: [0, 0, 0, 0],
  TextureScroll2: [0, 0, 0, 0],
  MaskScroll: [0, 0, 0, 0],
  TextureTransform1: [0, 0, 1, 1],
  TextureTransform2: [0, 0, 1, 1],
  MaskTransform: [0, 0, 1, 1],
};
export const DRAWN_OPTIONS = {
  VARIATION: ['REGULAR'],
  COLOR_TYPE: ['DEFAULT'],
  UBER_DEPTH: ['UBER_DEPTH_OFF', 'UBER_DEPTH_ON'],
  DIFFUSE_MAP_COUNT: ['ONE', 'TWO', 'THREE'],
  MASK_TEXTURE_SAMPLING: ['WRAP', 'CLAMP'],
  MASK_TRANSFORM: ['OFF', 'ON'],
  BINDLESS: ['OFF', 'ON'],
  BINDLESS_RENDERING: ['BINDLESS_RENDERING_DISABLED'],
  V5_DEBUG: ['OFF'],
  SPACE_OBJECT_CLIPPING: ['SOC_DISABLED', 'SOC_ENABLED'],
};
const LONE = 'Tr2FloatParameter';
const QUIET_ACTIONS = ['Tr2ActionPlaySound', 'Tr2ActionPlayMeshAnimation', 'Tr2ActionSetValue'];
const MAX_HOPS = 8;
const SAMPLES = 16;
const STEADY = 1e-3;
const MAX_PASSES = 16;
export const EFFECT_VERTEX_CAP = 4096;
export const MORE_VERTEX_CAP = 28672;
const VERTEX_NUMBERS = 8;
export const AT_REST = { ShipSpeed: () => 0, ShipMaxSpeed: () => 1 };
const SETTLED = { ...AT_REST, StateTime: () => Infinity, CurveSetTime: () => 0 };
const midway = (from, to) => (from + to) / 2;
const MEAN_NOISE = {
  fractal: () => 0.5,
  noise: () => 0.5,
  randomConstant: midway,
  randconst: midway,
  randhash: midway,
};
const EXPRESSION_NUMBERS = ['input1', 'input2', 'input3', 'input4'];

function holds(condition, variables) {
  try {
    return evaluate(condition, { variables, functions: SETTLED }) !== 0;
  } catch {
    return false;
  }
}

function standing(value, variables) {
  try {
    return evaluate(value, { variables, functions: AT_REST });
  } catch {
    throw new Error(`a controller drives it by ${value}`);
  }
}

const SHIP_AT_REST = { ActivationStrength: 1 };

export function restActions(controller) {
  const variables = Object.fromEntries(
    (controller.variables ?? []).map(({ name, defaultValue }) => [
      name,
      SHIP_AT_REST[name] ?? defaultValue ?? 0,
    ])
  );
  return (controller.stateMachines ?? []).flatMap((machine) => {
    let state = machine.startState ?? machine.states?.[0];
    for (let hop = 0; state && hop < MAX_HOPS; hop++) {
      const taken = (state.transitions ?? []).find((transition) =>
        holds(transition.condition ?? '', variables)
      );
      const next = taken && machine.states.find((other) => other.name === taken.name);
      if (!next) break;
      state = next;
    }
    return (state?.actions ?? []).map((action) => ({ action, variables }));
  });
}

function hermite(from, to, length, along) {
  const [a, b] = [from.rightTangent * length, to.leftTangent * length];
  const [square, cube] = [along * along, along * along * along];
  return (
    (2 * cube - 3 * square + 1) * from.value +
    (cube - 2 * square + along) * a +
    (3 * square - 2 * cube) * to.value +
    (cube - square) * b
  );
}

export function scalarAt(curve, time) {
  const keys = curve?.keys ?? [];
  if (keys.length === 0) return 0;
  const at = time / (curve.timeScale ?? 1) - (curve.timeOffset ?? 0);
  if (at <= keys[0].time) return keys[0].value;
  if (at >= keys.at(-1).time) return keys.at(-1).value;
  const next = keys.findIndex((key) => key.time > at);
  const [from, to] = [keys[next - 1], keys[next]];
  const length = to.time - from.time;
  const along = (at - from.time) / length;
  if (from.interpolation === 0) return from.value;
  if (from.interpolation === 1) return from.value + (to.value - from.value) * along;
  return hermite(from, to, length, along);
}

const MIXER = 'Tr2CurveColorMixer';
const LUMA = [0.2126, 0.7152, 0.0722];

export function mixed({
  color1 = [1, 1, 1, 1],
  color2,
  lerpValue = 0,
  saturation = 1,
  brightness = 1,
}) {
  const color = color1.map((value, i) => value + ((color2?.[i] ?? value) - value) * lerpValue);
  const grey = LUMA.reduce((sum, weight, i) => sum + weight * color[i], 0);
  return [
    ...color.slice(0, 3).map((value) => (grey + (value - grey) * saturation) * brightness),
    color[3],
  ];
}

const displayed = (value) => Math.max(value, 0) ** (1 / 2.2);

function turned([yaw, pitch, roll]) {
  const [y, p, r] = [yaw, pitch, roll].map((angle) => angle / 2);
  const [sy, cy, sp, cp, sr, cr] = [
    Math.sin(y),
    Math.cos(y),
    Math.sin(p),
    Math.cos(p),
    Math.sin(r),
    Math.cos(r),
  ];
  return [
    cy * sp * cr + sy * cp * sr,
    sy * cp * cr - cy * sp * sr,
    cy * cp * sr - sy * sp * cr,
    cy * cp * cr + sy * sp * sr,
  ];
}

export function curveValue(curve, time) {
  if (curve.class === MIXER) return mixed(curve);
  if (curve.class === 'Tr2CurveScalar') return scalarAt(curve, time);
  if (curve.class === 'Tr2CurveVector3')
    return [curve.x, curve.y, curve.z].map((axis) => scalarAt(axis, time));
  if (curve.class === 'Tr2CurveColor') {
    const color = [curve.r, curve.g, curve.b, curve.a].map((channel) => scalarAt(channel, time));
    return curve.srgbOutput ? color.map((value, i) => (i < 3 ? displayed(value) : value)) : color;
  }
  if (curve.class === 'Tr2CurveEulerRotation')
    return turned([curve.yaw, curve.pitch, curve.roll].map((axis) => scalarAt(axis, time)));
  if (curve.class === 'TriPerlinCurve') return (curve.offset ?? 0) + (curve.scale ?? 1) / 2;
  if (curve.class === 'Tr2CurveScalarExpression') return evaluated(curve.expression, curve, time);
  if (curve.class === 'Tr2CurveVector3Expression')
    return [curve.expressionX, curve.expressionY, curve.expressionZ].map((expression) =>
      evaluated(expression, curve, time)
    );
  if (curve.class === 'Tr2CurveEulerRotationExpression')
    return turned(
      [curve.expressionYaw, curve.expressionPitch, curve.expressionRoll].map((expression) =>
        evaluated(expression, curve, time)
      )
    );
  throw new Error(`a curve of the kind ${curve.class} is not read`);
}

const clamp = (value, least, most) => Math.min(Math.max(value, least), most);

function evaluated(expression, curve, time) {
  if (!expression) return 0;
  const inputAt = (index, at) => {
    const source = curve.inputs?.[Math.trunc(index + 0.5)];
    return source ? curveValue(source, at) : 0;
  };
  const variables = { time, pi: Math.PI, pi2: 2 * Math.PI };
  for (const name of EXPRESSION_NUMBERS) variables[name] = curve[name] ?? 0;
  return evaluate(expression, {
    variables,
    functions: {
      ...MEAN_NOISE,
      input: (index) => inputAt(index, time),
      inputAt,
      clamp,
      sin: Math.sin,
      cos: Math.cos,
    },
  });
}

function lastKey(curve) {
  const channels = curve.keys ? [curve] : [curve.x, curve.y, curve.z, curve.r, curve.g, curve.b];
  return Math.max(0, ...channels.flatMap((channel) => channel?.keys?.at(-1)?.time ?? []));
}

function moves(curve, from, to) {
  const first = [curveValue(curve, from)].flat();
  return Array.from({ length: SAMPLES }, (_, i) => from + ((to - from) * (i + 1)) / SAMPLES).some(
    (time) => [curveValue(curve, time)].flat().some((part, i) => Math.abs(part - first[i]) > STEADY)
  );
}

const NUMBERS = ['float', 'uint', 'bool'];

const partIndex = (part) =>
  part?.length === 1 ? Math.max('xyzw'.indexOf(part), 'rgba'.indexOf(part)) : -1;

function sourcePart(value, attribute = '') {
  const at = partIndex(attribute.split('.')[1]);
  if (at < 0 || !Array.isArray(value)) return value;
  if (at >= value.length) throw new Error(`a part ${attribute} its source does not have`);
  return value[at];
}

export function write(target, path, value, scale, offset) {
  const [name, part] = path.split('.');
  const axis = Array.isArray(value) ? -1 : partIndex(part);
  const before = target[name];
  const scalar = NUMBERS.includes(PARTICLE_CLASSES[target.class]?.[name]);
  const bare = scalar || target.class === LONE || target.class === VARIABLE;
  const old = before ?? (bare ? undefined : DEFAULTS[name]);
  const isNumber = scalar || (old !== undefined && !Array.isArray(old));
  if (Array.isArray(value) && isNumber) return false;
  if (axis >= 0) {
    target[name] = [...(old ?? [0, 0, 0, 0])];
    target[name][axis] = value * scale + offset[0];
  } else if (Array.isArray(value)) {
    target[name] = (old ?? value).map((kept, i) =>
      i < value.length ? value[i] * scale + offset[i] : kept
    );
  } else if (Array.isArray(old)) target[name] = old.map((_, i) => value * scale + offset[i]);
  else target[name] = value * scale + offset[0];
  return [target[name]].flat().some((part, i) => part !== [before].flat()[i]);
}

export function everyNode(root, childrenOf = (node) => node.objects ?? []) {
  const nodes = [];
  const visit = (node) => {
    nodes.push(node);
    childrenOf(node).forEach(visit);
  };
  visit(root);
  return nodes;
}

function rangeOf(set, plays) {
  const whole = { from: 0, to: Math.max(0, ...(set.curves ?? []).map(lastKey)), looped: false };
  const ranges = plays
    .filter((play) => play.curveSetName === set.name)
    .map((play) => {
      if (!play.rangeName) return whole;
      const range = (set.ranges ?? []).find((other) => other.name === play.rangeName);
      return (
        range && {
          from: range.startTime ?? 0,
          to: range.endTime ?? 0,
          looped: Boolean(range.looped),
        }
      );
    })
    .filter(Boolean);
  if (set.playOnLoad !== false) ranges.push(whole);
  return ranges[0] ?? null;
}

export function playedRange(set, plays) {
  const range = rangeOf(set, plays);
  return range && [range.from, range.to];
}

const CAMERA = 'EveCameraFxAttributes';

const VARIABLE = 'Tr2ControllerFloatVariable';
const SHIP_FX = 'EveSpaceObjectFxAttributes';
const SHIP_FX_AT_REST = { activationStrength: 1, activeTurretCount: 0, killCount: 0 };

const bindingsOf = (set) =>
  (set.bindings ?? []).filter(({ sourceObject }) => sourceObject?.class !== CAMERA);

export function sourceAt({ sourceObject, sourceAttribute }, time) {
  if (sourceObject.class === VARIABLE && sourceAttribute === 'value') {
    const { name, value, defaultValue } = sourceObject;
    return SHIP_AT_REST[name] ?? value ?? defaultValue ?? 0;
  }
  if (sourceObject.class !== SHIP_FX)
    return sourcePart(curveValue(sourceObject, time), sourceAttribute);
  if (!Object.hasOwn(SHIP_FX_AT_REST, sourceAttribute))
    throw new Error(`the ship's ${sourceAttribute}, which the ring does not know`);
  return SHIP_FX_AT_REST[sourceAttribute];
}

const boundValue = (binding, time, colors) =>
  binding.sourceObject.class === INHERITS
    ? colors[binding.sourceAttribute]
    : sourceAt(binding, time);

export function restEffect(root, played = [], colors = {}) {
  const nodes = everyNode(root);
  const steps = [];
  const plays = [...played];
  for (const controller of nodes.flatMap((node) => node.controllers ?? [])) {
    for (const { action, variables } of restActions(controller)) {
      if (action.unread && !QUIET_ACTIONS.includes(action.class))
        throw new Error(`a controller's ${action.class} is not read`);
      if (action.class === 'Tr2ActionPlayCurveSet') plays.push(action);
      else if (action.class === 'Tr2ActionAnimateCurveSet') {
        if (action.curveSet)
          steps.push({
            set: action.curveSet,
            time: standing(action.value, variables),
          });
      } else if (!QUIET_ACTIONS.includes(action.class))
        throw new Error(`a controller's ${action.class} is not read`);
    }
  }
  let flickers = 0;
  const loops = [];
  for (const set of nodes.flatMap((node) => node.curveSets ?? [])) {
    const range = rangeOf(set, plays);
    if (!range) continue;
    const { from, to } = range;
    if (range.looped) loops.push({ set, range });
    const sources = new Set(bindingsOf(set).map((binding) => binding.sourceObject));
    for (const curve of sources) {
      if (!curve || [INHERITS, MIXER, SHIP_FX, VARIABLE].includes(curve.class)) continue;
      if (curve.class === 'TriPerlinCurve' || moves(curve, from, to)) flickers += 1;
    }
    steps.push({ set, time: from });
  }
  const bound = steps.flatMap(({ set, time }) =>
    bindingsOf(set)
      .filter((binding) => binding.sourceObject && binding.destinationObject)
      .map((binding) => ({ set, binding, time }))
  );
  const lacking = new Set();
  const pass = (timeOf) => {
    for (const one of bound) {
      const { binding } = one;
      const value = boundValue(binding, timeOf(one), colors);
      if (value === undefined) lacking.add(binding.sourceAttribute);
      else
        write(
          binding.destinationObject,
          binding.destinationAttribute ?? '',
          value,
          binding.scale ?? 1,
          binding.offset ?? [0, 0, 0, 0]
        );
    }
  };
  const written = () =>
    JSON.stringify(
      bound.map(
        ({ binding }) =>
          binding.destinationObject[(binding.destinationAttribute ?? '').split('.')[0]]
      )
    );
  const settle = (timeOf) => {
    let before = written();
    for (let passes = 1; ; passes++) {
      pass(timeOf);
      const after = written();
      if (after === before) return;
      if (passes === MAX_PASSES) throw new Error('its bindings never settle');
      before = after;
    }
  };
  settle(({ time }) => time);
  for (const { set, range } of loops)
    markPulses(set, range, (moment) => settle((one) => (one.set === set ? moment : one.time)));
  return { flickers, lacking: [...lacking] };
}

export function compose(scaling = DEFAULTS.scaling, rotation = DEFAULTS.rotation, translation) {
  const [x, y, z, w] = rotation;
  const turn = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
  return [
    ...turn.flatMap((row, axis) => [...row.map((value) => value * scaling[axis]), 0]),
    ...(translation ?? DEFAULTS.translation),
    1,
  ];
}

export function multiply(a, b) {
  return Array.from({ length: 16 }, (_, i) => {
    const [row, column] = [Math.floor(i / 4), i % 4];
    return [0, 1, 2, 3].reduce((sum, k) => sum + a[row * 4 + k] * b[k * 4 + column], 0);
  });
}

export const rowOf = (matrix, row) => matrix.slice(row * 4, row * 4 + 3);
export const lengthOf = (vector) => Math.hypot(...vector);

export const reachOf = (matrix) =>
  (lengthOf(rowOf(matrix, 0)) + lengthOf(rowOf(matrix, 1)) + lengthOf(rowOf(matrix, 2))) / 3;

const sizeOnly = (matrix) => compose([0, 1, 2].map((row) => lengthOf(rowOf(matrix, row))));

function volume(matrix) {
  const [a, b, c] = [0, 1, 2].map((row) => rowOf(matrix, row));
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

function haloOf(world) {
  const facing = rowOf(world, 2);
  const length = lengthOf(facing) || 1;
  return { at: rowOf(world, 3), axis: facing.map((value) => value / length) };
}

function valuesOf(effect, defaults) {
  const parameters = effect.parameters ?? [];
  if (parameters.some(({ unread }) => unread))
    throw new Error('a shader setting it could not read');
  const lone = ({ class: kind, value }) => (kind === LONE ? [value ?? 1, 0, 0, 0] : value);
  return {
    ...defaults,
    ...Object.fromEntries((effect.constParameters ?? []).map(({ name, value }) => [name, value])),
    ...Object.fromEntries(parameters.map((parameter) => [parameter.name, lone(parameter)])),
  };
}

const mapsOf = (effect) =>
  Object.fromEntries(
    (effect.resources ?? []).map(({ name, resourcePath }) => [name, resourcePath])
  );

const tinted = ({ DiffuseColor, Brightness }) =>
  DiffuseColor.slice(0, 3).map((value) => value * Brightness[0]);

const PLAIN_DEFAULTS = {
  DiffuseColor: [1, 1, 1, 1],
  Brightness: [1, 0, 0, 0],
  TextureScaling: [1, 1, 1, 1],
  TextureTranslation: [0, 0, 0, 0],
};

function plainLayer(area, effect) {
  const values = valuesOf(effect, PLAIN_DEFAULTS);
  const map = mapsOf(effect).DiffuseMap;
  if (!map) throw new Error('a layer that names no texture');
  const { TextureTranslation: at, TextureScaling: scale } = values;
  return {
    first: area.index ?? 0,
    count: area.count ?? 1,
    twoSided: false,
    clamp: false,
    maps: [map, WHITE],
    color: tinted(values),
    fresnel: EVEN_LIGHT,
    transforms: [
      [at[0], at[1], scale[0], scale[1]],
      UBER_DEFAULTS.TextureTransform2,
      UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [UBER_DEFAULTS.TextureScroll1, UBER_DEFAULTS.TextureScroll2, UBER_DEFAULTS.MaskScroll],
  };
}

const DEPTHS = {
  [UBER]: { metres: 10, soft: (depth) => [depth, 0, 0, 0.5] },
  [INSTANCED]: { metres: 1, soft: (depth) => [0, depth, depth, 0] },
};

function softOf(effect, options) {
  const read = options.UBER_DEPTH === 'UBER_DEPTH_ON' && DEPTHS[effect.effectFilePath];
  return read
    ? { soft: read.soft(valuesOf(effect, { Depth: [read.metres, 0, 0, 0] }).Depth[0]) }
    : {};
}

export function uberLayer(area, effect) {
  const options = Object.fromEntries(effect.options ?? []);
  for (const [option, value] of Object.entries(options)) {
    if (!DRAWN_OPTIONS[option]?.includes(value))
      throw new Error(`the shader option ${option}=${value}`);
  }
  const values = valuesOf(effect, UBER_DEFAULTS);
  const maps = mapsOf(effect);
  const twoSided = effect.effectFilePath === TWO_SIDED;
  const single = !twoSided && options.DIFFUSE_MAP_COUNT === 'ONE';
  const wanted = single ? ['DiffuseMap1', 'MaskMap'] : ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'];
  if (!wanted.every((name) => maps[name])) throw new Error('a layer that names no texture');
  const moved = !twoSided && options.MASK_TRANSFORM === 'ON';
  return {
    first: area.index ?? 0,
    count: area.count ?? 1,
    twoSided,
    clamp: twoSided || options.MASK_TEXTURE_SAMPLING === 'CLAMP',
    maps: wanted.map((name) => maps[name]),
    color: values.DiffuseColor.slice(0, 3).map(
      (value) => value * (options.DIFFUSE_MAP_COUNT === 'THREE' ? THIRD_MAP_LEVEL : 1)
    ),
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [
      values.TextureTransform1,
      single ? UBER_DEFAULTS.TextureTransform2 : values.TextureTransform2,
      moved ? values.MaskTransform : UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [
      values.TextureScroll1,
      single ? UBER_DEFAULTS.TextureScroll2 : values.TextureScroll2,
      moved ? values.MaskScroll : UBER_DEFAULTS.MaskScroll,
    ],
    ...softOf(effect, options),
  };
}

const READ_AREAS = ['opaqueAreas', 'transparentAreas', 'additiveAreas'];
const OTHER_AREAS = MESH_AREAS.filter((list) => !READ_AREAS.includes(list));
export const ALPHA_MAP = '#alpha';
const QUADS = [
  'res:/graphics/effect/managed/space/spaceobject/v5/quad/quadv5.fx',
  'res:/graphics/effect/managed/space/spaceobject/v5/quad/unpacked_quadv5.fx',
];

const isBlack = (area) =>
  area.effect?.effectFilePath === PLAIN &&
  tinted(valuesOf(area.effect, PLAIN_DEFAULTS)).every((value) => value === 0);

const isQuad = (area) =>
  !area.reversed &&
  QUADS.includes(area.effect?.effectFilePath) &&
  Object.fromEntries(area.effect.options ?? []).SPACE_OBJECT_TRANSPARENCY === 'SOT_OPAQUE';

function meshOpaques(mesh) {
  return (mesh.opaqueAreas ?? [])
    .filter((area) => !hidden(area) && isQuad(area))
    .map((area) => ({
      mesh: mesh.geometryResPath,
      first: area.index ?? 0,
      count: area.count ?? 1,
      textures: (area.effect.resources ?? [])
        .filter((resource) => resource?.name && resource.resourcePath)
        .map(({ name, resourcePath }) => ({ name, resFilePath: resourcePath })),
    }));
}

function solidLayer(area) {
  if (area.effect?.effectFilePath !== PLAIN) throw new Error("a mesh's opaqueAreas");
  const layer = plainLayer(area, area.effect);
  if (layer.color.some((value) => value !== 0)) throw new Error("a mesh's opaqueAreas");
  return { ...layer, solid: true };
}

function addedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path === PLAIN) return plainLayer(area, area.effect);
  if (path !== UBER && path !== TWO_SIDED) throw new Error(`the shader ${path}`);
  return uberLayer(area, area.effect);
}

function blendedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path !== PLAIN && path !== UBER) throw new Error(`the shader ${path}`);
  const layer = addedLayer(area);
  const plain = path === PLAIN;
  const values = valuesOf(area.effect, plain ? PLAIN_DEFAULTS : UBER_DEFAULTS);
  return {
    ...layer,
    twoSided: plain,
    alpha: values.DiffuseColor[3] * (plain ? values.Brightness[0] : 1),
    maps: layer.maps.map((map) => `${map}${ALPHA_MAP}`),
  };
}

function meshLayers({ mesh = {}, pulse: beats }, skipped, mirrored) {
  if (hidden(mesh)) return [];
  if (beats?.fault) skipped.push(beats.fault);
  const other = OTHER_AREAS.find((list) => (mesh[list] ?? []).length > 0);
  if (other) skipped.push(`a mesh's ${other}`);
  const drawn = (areas, layerOf) =>
    areas.flatMap((area) => {
      if (hidden(area)) return [];
      try {
        const layer = layerOf(area);
        if (area.reversed && !mirrored) throw new Error('a mesh area drawn inside out');
        const pulse = beats?.times ? layerPulse(beats, area, layer.fresnel) : null;
        const unlit = layer.fresnel[1] === 0 && !(pulse && everLit(pulse));
        if (layer.alpha === undefined ? unlit : round4(layer.alpha) <= 0) return [];
        return [{ ...layer, mesh: mesh.geometryResPath, ...(pulse ? { pulse } : {}) }];
      } catch (error) {
        skipped.push(error.message);
        return [];
      }
    });
  return [
    ...drawn(
      (mesh.opaqueAreas ?? []).filter((area) => !isQuad(area)),
      solidLayer
    ),
    ...drawn(mesh.transparentAreas ?? [], blendedLayer),
    ...drawn(mesh.additiveAreas ?? [], addedLayer),
  ];
}

function cardOf(node) {
  if (node.class !== 'EveChildMesh' || (node.mesh && hidden(node.mesh))) return null;
  const areas = (node.mesh?.additiveAreas ?? []).filter((area) => !hidden(area));
  return areas.length === 1 && areas[0].effect?.effectFilePath === CARD ? areas[0].effect : null;
}

export const REFERENCE = 'Tr2ControllerReference';
export const PLAYS = 'Tr2ActionPlayCurveSet';

export function playsAt(controller) {
  const machines = controller.stateMachines ?? [];
  const states = machines.flatMap((machine) => machine.states ?? []);
  const read = [
    controller,
    ...(controller.variables ?? []),
    ...machines,
    ...states,
    ...states.flatMap((state) => state.transitions ?? []),
  ];
  const actions = states.flatMap((state) => state.actions ?? []);
  if (
    read.some((part) => part.unread) ||
    actions.some((action) => action.class === PLAYS && action.unread)
  )
    throw new Error('a controller that plays its curves could not be read');
  return restActions(controller)
    .map(({ action }) => action)
    .filter((action) => action.class === PLAYS);
}

const SOUND_CURVE = 'AudEventCurve';

export function assertDriversRead(root) {
  const seen = new Set();
  const check = (driver) => {
    if (typeof driver !== 'object' || driver === null || seen.has(driver)) return;
    seen.add(driver);
    if (driver.class === SOUND_CURVE) return;
    if (driver.unread) throw new Error('something that drives it that it could not read');
    for (const [key, part] of Object.entries(driver))
      if (key !== 'destinationObject' && key !== 'actions') check(part);
  };
  for (const node of everyNode(root)) {
    check(
      (node.controllers ?? []).filter(
        (controller) => !(controller.class === REFERENCE && controller.path)
      )
    );
    check(node.curveSets);
  }
}

function facesScreen(across, up) {
  const [wide, tall] = [lengthOf(across), lengthOf(up)];
  const none = (value, whole) => Math.abs(value) <= UPRIGHT_SLACK * whole;
  if (!none(across[2], wide) || !none(up[2], tall)) return false;
  if (none(across[1], wide) && none(up[0], tall)) return true;
  const dot = across[0] * up[0] + across[1] * up[1];
  return none(wide - tall, wide) && none(dot, wide * tall);
}

export function effectDraws(root, placement = {}, states, parts) {
  const layers = [];
  const flares = [];
  const halos = [];
  const turned = [];
  const opaques = [];
  const skipped = [];
  let lights = 0;
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent, carried = 0, below = null, halo = null) => {
    if (hidden(node)) return;
    if (node.unread) {
      skipped.push(`a ${node.class} it could not read`);
      return;
    }
    const local = localOf(node);
    const world = multiply(local, parent);
    const { part, why } = rideOf(node, states, parts, carried, world);
    if (part === null) {
      skipped.push(why);
      return;
    }
    const riding = part > 0 ? { part } : {};
    const modifiers = ridden(node, states).map((modifier) => modifier.class);
    const haloed = !halo && modifiers.join() === HALO;
    const fading = haloed ? haloOf(world) : halo;
    const glow = (matrix, flare) => {
      if (!fading) flares.push({ at: rowOf(matrix, 3), ...flare, ...riding });
      else
        halos.push({
          ...fading,
          offset: haloed ? [0, 0, 0] : rowOf(matrix, 3),
          ...flare,
          ...riding,
        });
    };
    const card = haloed || (!halo && modifiers.join() === BILLBOARD) ? cardOf(node) : null;
    if (card) {
      const size = [0, 1].map((row) => lengthOf(rowOf(world, row)));
      const light = tinted(valuesOf(card, PLAIN_DEFAULTS));
      if (size[0] * size[1] > 0 && light.some((value) => value > 0))
        glow(world, { size, light, soft: true });
      return;
    }
    const turnsAgain = modifiers.some((name) => TURNS[name] === TO_EYE);
    if (halo && (turnsAgain || !['EveChildQuad', 'EveChildContainer'].includes(node.class))) {
      skipped.push(`${node.class === 'EveChildMesh' ? 'a mesh' : `a ${node.class}`} ${UNDER_HALO}`);
      return;
    }
    const unread =
      modifiers.find(
        (name) => !(name in TURNS) && !(haloed && node.class === 'EveChildContainer')
      ) ?? (node.class === 'EveChildMesh' ? undefined : modifiers.find((name) => name === FACING));
    if (unread) {
      skipped.push(`the modifier ${unread}`);
      return;
    }
    const billboard = modifiers.some((name) => TURNS[name] === TO_EYE);
    const loose = billboard || haloed ? sizeOnly(world) : below && multiply(local, below);
    const frame = loose ? [...loose.slice(0, 12), ...world.slice(12)] : world;
    const turn = loose ? TO_EYE : Math.max(0, ...modifiers.map((name) => TURNS[name]));
    lights += (node.lights ?? []).length;
    if (node.class === 'EveChildMesh') {
      if (!hidden(node.mesh ?? {}) && volume(world) !== 0)
        for (const opaque of meshOpaques(node.mesh ?? {}))
          opaques.push({ ...opaque, frame: world, ...riding });
      for (const layer of meshLayers(node, skipped, volume(frame) < 0)) {
        if (volume(world) !== 0)
          layers.push({
            ...layer,
            facing: turn,
            frame,
            ...riding,
          });
      }
    } else if (node.class === 'EveChildQuad') {
      if (node.effect?.effectFilePath !== FLARE) {
        skipped.push(`the shader ${node.effect?.effectFilePath}`);
        return;
      }
      const brightness = node.brightness ?? 1;
      const sides = [rowOf(local, 0), rowOf(local, 1)];
      const [wide, tall] = sides.map(lengthOf);
      const reach = reachOf(halo ? below : parent);
      if (brightness === 0 || wide * tall * reach === 0) return;
      const light = (node.color ?? DEFAULTS.color).slice(0, 3).map((value) => value * brightness);
      if (facesScreen(...sides))
        glow(halo ? loose : world, { size: [wide * reach, tall * reach], light });
      else if (halo) skipped.push('a turned flare');
      else {
        const axes = sides.map((side) => side.map((value) => value * reach));
        turned.push({ at: rowOf(world, 3), axes, light, ...riding });
      }
    } else if (node.class !== 'EveChildContainer') {
      if (node.class !== SMART_LIGHT_SET) skipped.push(`a ${node.class}`);
      return;
    }
    for (const child of node.objects ?? []) walk(child, world, part, loose, fading);
  };
  walk(placed, IDENTITY);
  return { layers, flares, halos, turned, opaques, skipped: [...new Set(skipped)], lights };
}

export function effectTextures(draws) {
  return [...new Set(draws.flatMap(({ layers }) => layers.flatMap((layer) => layer.maps)))];
}

export function effectMeshes(draws) {
  return [...new Set(draws.flatMap(({ layers }) => layers.map((layer) => layer.mesh)))];
}

const flareHead = ({ at, size: [width, height], light, soft }, centre, size) => [
  ...at.map((value, axis) => round5((value - centre[axis]) / size)),
  round5((soft ? -width : width) / size),
  round5(height / size),
  ...light.map(round4),
];

export function haloRows(halos, centre, size) {
  const scaled = (value) => round5(value / size);
  return halos.map(({ offset, axis, part = 0, ...flare }) => [
    ...flareHead(flare, centre, size),
    ...axis.map(round4),
    0,
    ...offset.map((value) => round5(value / size)),
    0,
    part,
    1,
  ]);
}

export function turnedRows(turned, centre, size) {
  const scaled = (value) => round5(value / size);
  return turned.map(({ at, axes: [across, up], light, part = 0 }) => [
    ...at.map((value, axis) => scaled(value - centre[axis])),
    0,
    0,
    ...light.map(round4),
    ...across.map(scaled),
    0,
    ...up.map(scaled),
    0,
    part,
    0,
    1,
  ]);
}

function layersByBlend(layers, written) {
  const blended = layers.filter((layer) => layer.alpha !== undefined);
  return {
    layers: layers.filter((layer) => layer.alpha === undefined).map(written),
    ...(blended.length > 0 ? { alphaLayers: blended.map(written) } : {}),
  };
}

export function effectEntry(draws, meshes, files, centre, size) {
  const halos = haloRows(draws.halos ?? [], centre, size);
  const turned = turnedRows(draws.turned ?? [], centre, size);
  const paths = effectMeshes([draws]).filter((path) => meshes.has(path));
  const kept = draws.layers.filter(
    (layer) => meshes.has(layer.mesh) && layer.maps.every((map) => files.has(map))
  );
  const used = paths.filter((path) => kept.some((layer) => layer.mesh === path));
  return {
    lost: draws.layers.length - kept.length,
    entry: {
      meshes: used.map((path) => {
        const { vertices, indices } = meshes.get(path);
        return {
          vertices: vertices.flatMap(({ position, normal, uv }) => [
            ...position.map((value) => round5(value / size)),
            ...normal.map(round4),
            ...uv.map(round5),
          ]),
          indices,
        };
      }),
      ...layersByBlend(kept, (layer) => {
        const groups = meshes.get(layer.mesh).groups.slice(layer.first, layer.first + layer.count);
        return {
          mesh: used.indexOf(layer.mesh),
          first: (groups[0]?.[0] ?? 0) * 3,
          count: groups.reduce((sum, [, triangles]) => sum + triangles, 0) * 3,
          facing: Number(layer.facing),
          ...(layer.solid ? { solid: 1 } : {}),
          ...(layer.alpha === undefined ? {} : { alpha: round4(layer.alpha) }),
          twoSided: layer.twoSided ? 1 : 0,
          clamp: layer.clamp ? 1 : 0,
          maps: layer.maps.map((map) => files.get(map)),
          frame: [
            ...[0, 1, 2].flatMap((row) => rowOf(layer.frame, row)).map(round5),
            ...rowOf(layer.frame, 3).map((value, axis) => round5((value - centre[axis]) / size)),
          ],
          color: layer.color.map(round4),
          fresnel: layer.fresnel.map(round4),
          transforms: layer.transforms.flat().map(round4),
          scrolls: layer.scrolls.flat().map(round4),
          ...(layer.part ? { part: layer.part } : {}),
          ...(layer.soft
            ? { soft: layer.soft.map((value) => Number((value / size).toPrecision(5))) }
            : {}),
          ...(layer.pulse ? { pulse: layer.pulse } : {}),
        };
      }),
      flares: draws.flares.map((flare) => flareHead(flare, centre, size)),
      ...(halos.length > 0 ? { halos } : {}),
      ...(turned.length > 0 ? { turned } : {}),
    },
  };
}

const FACTION_GROUPS = {
  EveSOFDataFactionVisibilityGroupSet: { visibilityGroups: 'list' },
  EveSOFDataGenericString: { str: 'string' },
};

export function parseFactionGroups(bytes) {
  const set = parseFirst(bytes, 'EveSOFDataFactionVisibilityGroupSet', FACTION_GROUPS);
  return (set?.visibilityGroups ?? []).flatMap((group) => group?.str ?? []);
}

export function entryVertices({ meshes, layers, alphaLayers = [] }) {
  const onlyBlended = new Set(alphaLayers.map((layer) => layer.mesh));
  for (const { mesh } of layers) onlyBlended.delete(mesh);
  const counted = meshes.filter((_, mesh) => !onlyBlended.has(mesh));
  return counted.reduce((sum, mesh) => sum + mesh.vertices.length, 0) / VERTEX_NUMBERS;
}

const shown = (entry) =>
  [entry.layers, entry.alphaLayers, entry.flares, entry.halos, entry.turned].some(
    (list) => list?.length > 0
  );

export function effectEntries(picked, meshes, files) {
  const effects = {};
  const more = {};
  const carriedBy = {};
  const carriedMore = {};
  const problems = new Set();
  for (const [key, { centre, size, sets }] of Object.entries(picked)) {
    const [hull] = key.split('__');
    let carried = 0;
    let extra = 0;
    const entries = [];
    const past = [];
    for (const { group, draws } of sets) {
      const { entry, lost } = effectEntry(draws, meshes, files, centre, size);
      if (lost > 0)
        problems.add(`${hull}: ${lost} effect layers lack a mesh or a texture, so are not drawn`);
      const vertices = entryVertices(entry);
      if (carried + vertices <= EFFECT_VERTEX_CAP) {
        carried += vertices;
        if (shown(entry)) entries.push({ group, ...entry });
      } else if (!shown(entry)) continue;
      else if (extra + vertices <= MORE_VERTEX_CAP) {
        extra += vertices;
        past.push({ group, ...entry });
      } else
        problems.add(
          `${hull}: an effect set of ${vertices} vertices is left out, past the ${EFFECT_VERTEX_CAP + MORE_VERTEX_CAP} a hull may carry`
        );
    }
    if (entries.length > 0) effects[key] = entries;
    if (past.length > 0) more[key] = past;
    carriedBy[key] = carried;
    carriedMore[key] = extra;
  }
  return {
    effects,
    more,
    carried: carriedBy,
    carriedMore,
    problems: [...problems],
  };
}

export const listed = (names) => `${names.length} hulls (${names.slice(0, 3).join(', ')})`;

const DRAWN_LISTS = ['layers', 'flares', 'halos', 'turned'];

export async function pickEffects({
  reader,
  picks,
  types,
  factionGroups,
  factionColors = {},
  pointLit = [],
  bones = {},
  parts = {},
}) {
  const picked = {};
  const riders = {};
  const opaques = {};
  const left = new Map();
  const refused = new Map();
  const note = (notes, what, hull) => notes.set(what, (notes.get(what) ?? new Set()).add(hull));
  for (const [hull, { sets, controllers, centre, size }] of Object.entries(picks)) {
    const wearers = new Set(types.filter(([name]) => name === hull).map(([, faction]) => faction));
    for (const faction of wearers) {
      const groups = factionGroups[faction] ?? [];
      for (const set of sets) {
        if (!groups.includes(set.visibilityGroup)) continue;
        if (set.unreadable) {
          note(refused, 'a child set could not be read', hull);
          continue;
        }
        for (const item of set.items) {
          try {
            const found = await reader.draws(
              controllers,
              item,
              factionColors[faction],
              bones[hull],
              parts[hull]
            );
            for (const part of found.skipped) note(left, part, hull);
            if (found.lights > 0 && !pointLit.includes(hull))
              note(left, 'the light they cast on the hull', hull);
            if (found.flickers > 0) note(left, 'their flicker, held still', hull);
            const key = `${hull}__${faction}`;
            if (found.opaques?.length > 0)
              (opaques[key] ??= []).push(
                ...found.opaques.map((opaque) => ({
                  ...opaque,
                  group: set.visibilityGroup,
                }))
              );
            const riding = { layers: [], flares: [], halos: [], turned: [] };
            const draws = { ...found, layers: [], flares: [], halos: [], turned: [] };
            for (const list of DRAWN_LISTS)
              for (const drawn of found[list] ?? [])
                (drawn.part && drawn.alpha === undefined ? riding : draws)[list].push(drawn);
            if (DRAWN_LISTS.some((list) => riding[list].length > 0)) {
              riders[key] ??= {
                centre,
                size,
                layers: [],
                flares: [],
                halos: [],
                turned: [],
              };
              for (const list of DRAWN_LISTS) riders[key][list].push(...riding[list]);
            }
            if (DRAWN_LISTS.every((list) => draws[list].length === 0)) continue;
            picked[key] ??= { centre, size, sets: [] };
            picked[key].sets.push({ group: set.visibilityGroup, draws });
          } catch (error) {
            note(refused, error.message, hull);
          }
        }
      }
    }
  }
  const drawnHulls = new Set(
    [...Object.keys(picked), ...Object.keys(riders), ...Object.keys(opaques)].map(
      (key) => key.split('__')[0]
    )
  );
  const lines = (notes, drawn, word) =>
    [...notes].flatMap(([what, hulls]) => {
      const names = [...hulls].filter((hull) => drawnHulls.has(hull) === drawn);
      return names.length > 0 ? [word(listed(names), what)] : [];
    });
  const undrawn = (hulls, reason) => `effects not drawn on ${hulls}: ${reason}`;
  return {
    picked,
    riders,
    opaques,
    problems: [
      ...lines(left, true, (hulls, part) => `effects drawn without ${part} on ${hulls}`),
      ...lines(refused, true, (hulls, reason) => `effects drawn in part on ${hulls}: ${reason}`),
      ...lines(left, false, undrawn),
      ...lines(refused, false, undrawn),
    ],
  };
}
