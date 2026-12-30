import { PARTICLE_CLASSES, parseFirst } from './hologramEffectFile.mjs';
import { evaluate } from './hologramExpression.mjs';
import { localOf, pastList, ridden, rideOf } from './hologramPointLights.mjs';
import { lineSetRows } from './hologramLines.mjs';
import { markClocks, markPulses } from './hologramPulses.mjs';
import { cross } from './hologramSpins.mjs';
import { round4, round5 } from './hologramSkins.mjs';
import {
  SHADERS,
  hidden,
  LONE,
  valuesOf,
  tinted,
  PLAIN_DEFAULTS,
  meshOpaques,
  meshLayers,
  meshDistortion,
  UBER_QUAD,
  quadLayer,
} from './hologramEffectLayers.mjs';
import { rowOf } from './hologramEffectEntry.mjs';

export {
  EFFECT_VERTEX_CAP,
  MORE_VERTEX_CAP,
  rowOf,
  effectTextures,
  effectMeshes,
  haloRows,
  turnedRows,
  effectEntry,
  entryVertices,
  effectEntries,
} from './hologramEffectEntry.mjs';

export { SHADERS, hidden };
export {
  INSTANCED,
  DRAWN_OPTIONS,
  uberLayer,
  ALPHA_MAP,
  VOLUME_MAP,
  QUAD_MESH,
  quadMesh,
} from './hologramEffectLayers.mjs';

export const FLARE = `${SHADERS}flarequad.fx`;
const SOFT_FLARE = `${SHADERS}flarequadsoft.fx`;
const CARD = `${SHADERS}lensflares/flare.fx`;
const BILLBOARD = 'EveChildModifierBillboard2D';
const FACING = 'EveChildModifierCameraOrientedRotationConstrained';
const FACES_EYE = 'EveChildModifierBillboard3D';
const HALO = 'EveChildModifierHalo';
const FACES_SCREEN = 'EveChildModifierBillboard2D';
const UNDER_HALO = `under the modifier ${HALO}`;
const UPRIGHT_SLACK = 0.01;
const ON_ITS_AXIS = 1;
const TO_EYE = 2;
const TO_SCREEN = 3;
const TO_SCREEN_FADING = 4;
const TURNS = { [FACING]: ON_ITS_AXIS, [FACES_EYE]: TO_EYE };
const INHERITS = 'EveChildInheritProperties';
const PARTICLES = 'EveChildParticleSystem';
export const SMART_LIGHT_SET = 'EveChildSmartLightSet';
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const DEFAULTS = {
  scaling: [1, 1, 1],
  translation: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  color: [1, 1, 1, 1],
  value: [0, 0, 0, 0],
};
const QUIET_ACTIONS = [
  'Tr2ActionPlaySound',
  'Tr2ActionPlayMeshAnimation',
  'Tr2ActionSetValue',
  'Tr2ActionSetExternalControllerVariable',
];
const MAX_HOPS = 8;
const MAX_PASSES = 16;
const INTO_A_HELD_RANGE = 0.25;
export const AT_REST = { ShipSpeed: () => 0, ShipMaxSpeed: () => 1 };
const SETTLED = { StateTime: () => Infinity, CurveSetTime: () => 0 };
const driven = (held) => ({
  ...AT_REST,
  ...(held?.speed === undefined ? {} : { ShipSpeed: () => held.speed }),
  ...(held?.IsWarping === undefined ? {} : { IsAnimationPlaying: () => 0 }),
});
const midway = (from, to) => (from + to) / 2;
const MEAN_NOISE = {
  fractal: () => 0.5,
  noise: () => 0.5,
  randomConstant: midway,
  randconst: midway,
  randhash: midway,
};
const EXPRESSION_NUMBERS = ['input1', 'input2', 'input3', 'input4'];

function holds(condition, variables, held) {
  try {
    return evaluate(condition, { variables, functions: { ...SETTLED, ...driven(held) } }) !== 0;
  } catch {
    return false;
  }
}

function standing(value, variables, held) {
  try {
    return evaluate(value, { variables, functions: driven(held) });
  } catch {
    throw new Error(`a controller drives it by ${value}`);
  }
}

const SHIP_AT_REST = { ActivationStrength: 1 };

export const IN_SIEGE = { InSiegeMode: 1 };
export const AT_SPEED = { speed: 1e6 };
export const IN_WARP = { speed: 1e6, IsWarping: 1 };

const PLAY_SET = 'Tr2ActionPlayCurveSet';

export function playsFor(set, plays) {
  const named = plays.filter((play) => play.curveSetName === set.name);
  const over = named.filter(
    (play) => play.over && (set.ranges ?? []).some((range) => range.name === play.rangeName)
  );
  return [...over, ...named.filter((play) => !play.over)];
}

export function restActions(controller, held) {
  if (!held) return walkedActions(controller, {});
  const played = walkedActions(controller, {}).filter(({ action }) => action.class === PLAY_SET);
  return [
    ...walkedActions(controller, held).map(({ action, variables }) => ({
      action: action.class === PLAY_SET ? { ...action, over: true } : action,
      variables,
    })),
    ...played,
  ];
}

function walkedActions(controller, held) {
  const variables = Object.fromEntries(
    (controller.variables ?? []).map(({ name, defaultValue }) => [
      name,
      held[name] ?? SHIP_AT_REST[name] ?? defaultValue ?? 0,
    ])
  );
  return (controller.stateMachines ?? []).flatMap((machine) => {
    let state = machine.startState ?? machine.states?.[0];
    for (let hop = 0; state && hop < MAX_HOPS; hop++) {
      const taken = (state.transitions ?? []).find((transition) =>
        holds(transition.condition ?? '', variables, held)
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

const CYCLE = 1;
const MIRROR = 2;

function repeated({ keys, extrapolationBefore, extrapolationAfter }, at) {
  const first = keys[0].time;
  const length = keys.at(-1).time - first;
  const mode = at < first ? extrapolationBefore : at > first + length ? extrapolationAfter : 0;
  if (length <= 0 || (mode !== CYCLE && mode !== MIRROR)) return at;
  const turns = Math.floor((at - first) / length);
  const along = at - first - turns * length;
  return first + (mode === MIRROR && turns % 2 !== 0 ? length - along : along);
}

export function scalarAt(curve, time) {
  const keys = curve?.keys ?? [];
  if (keys.length === 0) return 0;
  const at = repeated(curve, time / (curve.timeScale ?? 1) - (curve.timeOffset ?? 0));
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
  if (curve.class === 'Tr2CurveConstant') return curve.value ?? [0, 0, 0, 0];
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
      radians: (degrees) => (degrees * Math.PI) / 180,
    },
  });
}

export function lastKey(curve) {
  const channels = curve.keys ? [curve] : [curve.x, curve.y, curve.z, curve.r, curve.g, curve.b];
  return Math.max(0, ...channels.flatMap((channel) => channel?.keys?.at(-1)?.time ?? []));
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

const HELD_RANGE = /siege|^warp(loop)?$/i;

function rangeOf(set, plays) {
  const whole = { from: 0, to: Math.max(0, ...(set.curves ?? []).map(lastKey)), looped: false };
  const ranges = playsFor(set, plays)
    .map((play) => {
      if (!play.rangeName) return whole;
      const range = (set.ranges ?? []).find((other) => other.name === play.rangeName);
      return (
        range && {
          from: range.startTime ?? 0,
          to: range.endTime ?? 0,
          looped: Boolean(range.looped),
          named: true,
          settles: HELD_RANGE.test(range.name),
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

export function clockOf({ scale }, { from, to, looped, named }) {
  const along = scale > 0 && scale !== 1 ? ['*', 't', scale] : 't';
  if (looped) return to > from ? ['+', ['wrap', along, to - from], from] : from;
  return named ? to : along;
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

export function progressOf(from, to, at) {
  if (at.length !== from.length || to.length !== from.length) return null;
  const span = to.map((value, i) => value - from[i]);
  const whole = span.reduce((sum, value) => sum + value * value, 0);
  if (whole === 0) return null;
  const done = span.reduce((sum, value, i) => sum + value * (at[i] - from[i]), 0) / whole;
  return Math.round(Math.min(Math.max(done, 0), 1) * 1000) / 1000;
}

export function restEffect(root, played = [], colors = {}, held, moment) {
  const nodes = everyNode(root);
  const steps = [];
  const plays = [...played];
  for (const controller of nodes.flatMap((node) => node.controllers ?? [])) {
    for (const { action, variables } of restActions(controller, held)) {
      if (action.unread && !QUIET_ACTIONS.includes(action.class))
        throw new Error(`a controller's ${action.class} is not read`);
      if (action.class === 'Tr2ActionPlayCurveSet') plays.push(action);
      else if (action.class === 'Tr2ActionAnimateCurveSet') {
        if (action.curveSet)
          steps.push({
            set: action.curveSet,
            time: standing(action.value, variables, held),
          });
      } else if (!QUIET_ACTIONS.includes(action.class))
        throw new Error(`a controller's ${action.class} is not read`);
    }
  }
  const loops = [];
  const clocks = steps.map(({ set, time }) => ({ set, at: time }));
  for (const set of nodes.flatMap((node) => node.curveSets ?? [])) {
    const range = rangeOf(set, plays);
    if (!range) continue;
    const { from, to } = range;
    if (range.looped) loops.push({ set, range });
    const settledIn = held && range.settles ? Math.max(0, Math.min(INTO_A_HELD_RANGE, (to - from) / 2)) : 0;
    clocks.push({ set, at: held && range.settles ? from + settledIn : clockOf(set, range) });
    const timed = moment && set.ranges?.find((other) => other.name === moment.range);
    steps.push({
      set,
      time: timed
        ? Math.min((timed.startTime ?? 0) + moment.at, timed.endTime ?? 0)
        : from + settledIn,
    });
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
  for (const { set } of steps) {
    const range = rangeOf(set, plays);
    if (range) markClocks(set, range, bindingsOf(set), sourceAt);
  }
  return { lacking: [...lacking], clocks };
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

function cardOf(node) {
  if (node.class !== 'EveChildMesh' || (node.mesh && hidden(node.mesh))) return null;
  const areas = (node.mesh?.additiveAreas ?? []).filter((area) => !hidden(area));
  return areas.length === 1 && areas[0].effect?.effectFilePath === CARD ? areas[0].effect : null;
}

export const REFERENCE = 'Tr2ControllerReference';
export const PLAYS = 'Tr2ActionPlayCurveSet';

export function playsAt(controller, held) {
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
  return restActions(controller, held)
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


function flatQuad(frame) {
  const normal = cross(rowOf(frame, 0), rowOf(frame, 1));
  const length = lengthOf(normal);
  if (length === 0) return null;
  if (normal.reduce((sum, value, i) => sum + value * frame[8 + i], 0) < 0)
    throw new Error('a mirrored quad');
  return [...frame.slice(0, 8), ...normal.map((value) => value / length), 0, ...frame.slice(12)];
}

export function effectDraws(root, placement = {}, states, parts) {
  const layers = [];
  const flares = [];
  const halos = [];
  const turned = [];
  const traffic = [];
  const lines = [];
  const opaques = [];
  const distortion = [];
  const skipped = [];
  const visits = [];
  let lights = 0;
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent, carried = 0, below = null, halo = null, freed = false) => {
    if (hidden(node)) return;
    if (node.unread) {
      if (node.class !== PARTICLES) skipped.push(`a ${node.class} it could not read`);
      return;
    }
    const local = localOf(node);
    const world = multiply(local, parent);
    const { part, why } = rideOf(node, states, parts, carried, world);
    if (part === null) {
      skipped.push(why);
      return;
    }
    visits.push([node, layers.length, flares.length, halos.length, turned.length]);
    const riding = part > 0 ? { part } : {};
    const spare = freed || pastList(node, states);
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
    const screen =
      node.class === 'EveChildMesh' && !halo && modifiers.length === 1
        ? { [FACES_SCREEN]: TO_SCREEN, [HALO]: TO_SCREEN_FADING }[modifiers[0]]
        : undefined;
    const turnsAgain = modifiers.some((name) => TURNS[name] === TO_EYE);
    if (halo && (turnsAgain || !['EveChildQuad', 'EveChildContainer'].includes(node.class))) {
      skipped.push(`${node.class === 'EveChildMesh' ? 'a mesh' : `a ${node.class}`} ${UNDER_HALO}`);
      return;
    }
    const unread = screen
      ? undefined
      : (modifiers.find(
          (name) => !(name in TURNS) && !(haloed && node.class === 'EveChildContainer')
        ) ??
        (node.class === 'EveChildMesh' ? undefined : modifiers.find((name) => name === FACING)));
    if (unread) {
      skipped.push(`the modifier ${unread}`);
      return;
    }
    const billboard = modifiers.some((name) => TURNS[name] === TO_EYE);
    const loose =
      billboard || haloed || screen ? sizeOnly(world) : below && multiply(local, below);
    const frame = loose ? [...loose.slice(0, 12), ...world.slice(12)] : world;
    const turn =
      screen ?? (loose ? TO_EYE : Math.max(0, ...modifiers.map((name) => TURNS[name])));
    const faced = screen
      ? {
          later: true,
          shaded: true,
          ...(screen === TO_SCREEN_FADING ? { axis: haloOf(world).axis } : {}),
        }
      : {};
    lights += (node.lights ?? []).length;
    if (node.class === 'EveChildMesh') {
      if (!hidden(node.mesh ?? {}) && volume(world) !== 0)
        for (const opaque of meshOpaques(node.mesh ?? {}))
          opaques.push({ ...opaque, frame: world, ...riding });
      for (const layer of meshDistortion(node, skipped, volume(frame) < 0))
        if (volume(world) !== 0) {
          const axis = faced.axis && { axis: faced.axis };
          distortion.push({ ...layer, ...axis, facing: turn, frame, ...riding });
        }
      for (const layer of meshLayers(node, skipped, volume(frame) < 0)) {
        if (layer.traffic) {
          if (part) skipped.push('traffic on a moving part');
          else if (volume(world) !== 0)
            traffic.push({ ...layer.traffic, frame: world, later: true });
        } else if (volume(world) !== 0)
          layers.push({
            ...layer,
            ...faced,
            facing: turn,
            frame,
            ...riding,
            ...(spare ? { spare } : {}),
          });
      }
    } else if (node.class === 'EveChildQuad' && node.effect?.effectFilePath === UBER_QUAD) {
      if (halo) {
        skipped.push(`a quad ${UNDER_HALO}`);
        return;
      }
      try {
        const color = node.color ?? DEFAULTS.color;
        const layer = quadLayer(node.effect, color, node.brightness ?? 1);
        const flat = flatQuad(frame);
        if (flat && round4(layer.alpha) > 0)
          layers.push({ ...layer, facing: turn, frame: flat, ...riding });
      } catch (error) {
        skipped.push(error.message);
      }
    } else if (node.class === 'EveChildQuad') {
      const gentle = node.effect?.effectFilePath === SOFT_FLARE ? { gentle: true } : {};
      if (!gentle.gentle && node.effect?.effectFilePath !== FLARE) {
        skipped.push(`the shader ${node.effect?.effectFilePath}`);
        return;
      }
      const brightness = node.brightness ?? 1;
      const sides = [rowOf(local, 0), rowOf(local, 1)];
      const [wide, tall] = sides.map(lengthOf);
      const reach = reachOf(halo ? below : parent);
      if (brightness === 0 || wide * tall * reach === 0) return;
      const light = (node.color ?? DEFAULTS.color).slice(0, 3).map((value) => value * brightness);
      if (facesScreen(...sides) && (halo || !gentle.gentle))
        glow(halo ? loose : world, { size: [wide * reach, tall * reach], light, ...gentle });
      else if (halo) skipped.push('a turned flare');
      else {
        const axes = sides.map((side) => side.map((value) => value * reach));
        turned.push({ at: rowOf(world, 3), axes, light, ...riding, ...gentle });
      }
    } else if (node.class === 'EveChildLineSet') {
      const { lines: drawn, skipped: why } = lineSetRows(node, world);
      skipped.push(...why);
      if (drawn && (part > 0 || halo || modifiers.length > 0)) skipped.push('lines that move or turn');
      else if (drawn) lines.push({ ...drawn, later: true });
    } else if (node.class !== 'EveChildContainer') {
      if (node.class !== SMART_LIGHT_SET) skipped.push(`a ${node.class}`);
      return;
    }
    for (const child of node.objects ?? []) walk(child, world, part, loose, fading, spare);
  };
  walk(placed, IDENTITY);
  const found = { layers, flares, halos, turned, distortion, traffic, lines, opaques };
  return { ...found, skipped: [...new Set(skipped)], lights, visits };
}

const FACTION_GROUPS = {
  EveSOFDataFactionVisibilityGroupSet: { visibilityGroups: 'list' },
  EveSOFDataGenericString: { str: 'string' },
};

export function parseFactionGroups(bytes) {
  const set = parseFirst(bytes, 'EveSOFDataFactionVisibilityGroupSet', FACTION_GROUPS);
  return (set?.visibilityGroups ?? []).flatMap((group) => group?.str ?? []);
}

export const listed = (names) => `${names.length} hulls (${names.slice(0, 3).join(', ')})`;

const DRAWN_LISTS = ['layers', 'flares', 'halos', 'turned', 'distortion', 'traffic', 'lines'];

export async function pickEffects({
  reader,
  picks,
  types,
  factionGroups,
  factionColors = {},
  pointLit = [],
  bones = {},
  parts = {},
  held,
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
              parts[hull],
              held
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
            const none = () => Object.fromEntries(DRAWN_LISTS.map((list) => [list, []]));
            for (const list of ['flares', 'halos', 'turned'])
              found[list] = found[list]?.filter(
                ({ light, live }) => live || light.some((value) => value > 0)
              );
            const riding = none();
            const draws = { ...found, ...none() };
            for (const list of DRAWN_LISTS)
              for (const drawn of found[list] ?? []) {
                const stays = drawn.alpha !== undefined || drawn.later || drawn.gentle;
                (drawn.part && !stays ? riding : draws)[list].push(drawn);
              }
            if (DRAWN_LISTS.some((list) => riding[list].length > 0)) {
              riders[key] ??= { centre, size, ...none() };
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
