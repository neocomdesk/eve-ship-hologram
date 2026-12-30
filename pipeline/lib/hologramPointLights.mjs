import {
  compose,
  curveValue,
  everyNode,
  hidden,
  IDENTITY,
  lengthOf,
  listed,
  multiply,
  playedRange,
  reachOf,
  restActions,
  rowOf,
  sourceAt,
  write,
} from './hologramEffects.mjs';
import { fitted, SAMPLE_TIMES, setAt, signalList, tabled } from './hologramLive.mjs';
import { COLOR_TYPE_NAMES, round4, round5 } from './hologramSkins.mjs';
import { signalAt } from '../../src/signals.ts';
import { saturated } from '../../src/lights.ts';
import { BOOSTER_ALWAYS_ON } from '../../src/shaders.ts';
import { glowShare } from '../../src/pointLights.ts';

export const POINT_LIGHT_CAP = 64;
export const EVERY_LIGHT_CAP = 2048;
export const POINT_LIGHT_FLOOR = 1;
export const MAX_LIGHT_PROFILES = 4;
export const EVERY_PROFILE_CAP = 32;
export const PROFILE_SAMPLES = 32;
const R16F = 111;
const DDS_HEADER = 128;
const SAMPLES = 64;
export const NOISE_MEAN = 0.5;
const SAME = 1e-3;
const LAST_BONE = 0x7fffffff;
const INHERITS = 'EveChildInheritProperties';
const SPOT = 'Tr2SpotLight';
const FACTION_LIGHT = 'Tr2FactionLight';
const LIGHTS_SURFACES = 1;
const BLACK = [0, 0, 0, 1];
const ORIGIN = [0, 0, 0];
const NO_OFFSET = [0, 0, 0, 0];
const OUTER_SCALE = 2;
const OWN_SCALE = 1;
const UNREAD_DRIVER = 'a light driven by a part of its file that is not read';

const placedIn = (point, frame) =>
  rowOf(frame, 3).map(
    (shift, axis) =>
      shift + point.reduce((sum, value, row) => sum + value * frame[row * 4 + axis], 0)
  );
export const boned = (index) => index !== undefined && index <= LAST_BONE;
const ATTACHED = 'EveChildModifierAttachToBone';
export const unheld = (node, states) =>
  (node.transformModifiers ?? []).filter(
    (modifier) => modifier.class !== ATTACHED || rides(modifier.boneIndex ?? 0, states)
  );
export const rides = (index, states) =>
  boned(index) && (states === undefined || (index < states.length && states[index] !== 'still'));
export const pastList = (node, states) =>
  states?.length > 0 &&
  (node.transformModifiers ?? []).some(
    ({ class: kind, boneIndex = 0 }) =>
      kind === ATTACHED && boned(boneIndex) && boneIndex >= states.length
  );
const SAME_TURN = 1e-4;
const SAME_PLACE = 1e-3;
export const onShipFrame = (frame) =>
  frame.every(
    (value, i) => Math.abs(value - IDENTITY[i]) <= (i >= 12 && i < 15 ? SAME_PLACE : SAME_TURN)
  );
export function rideOf(node, states, parts, part, frame) {
  const bones = (node.transformModifiers ?? [])
    .filter((modifier) => modifier.class === ATTACHED && rides(modifier.boneIndex ?? 0, states))
    .map((modifier) => parts?.[modifier.boneIndex ?? 0] ?? 0);
  if (bones.length === 0) return { part };
  if (bones.includes(0) || new Set([part, ...bones].filter(Boolean)).size > 1)
    return { part: null, why: 'what sits on a moving part' };
  if (onShipFrame(frame)) return { part: bones[0] };
  const derived = part === 0 ? (parts?.derive?.(bones[0], frame) ?? 0) : 0;
  if (derived > 0) return { part: derived };
  return {
    part: null,
    why: "what sits on a moving part, placed off the ship's frame",
  };
}
const SRT = 'EveChildModifierSRT';
export const ridden = (node, states) =>
  unheld(node, states).filter((modifier) => modifier.class !== ATTACHED && modifier.class !== SRT);
export function localOf(node) {
  const own =
    node.useSRT === false
      ? (node.localTransform ?? IDENTITY)
      : compose(node.scaling, node.rotation, node.translation);
  return (node.transformModifiers ?? [])
    .filter((modifier) => modifier.class === SRT)
    .reduce(
      (placed, { scaling, rotation, translation }) =>
        multiply(compose(scaling, rotation, translation), placed),
      own
    );
}
const brightnessOf = ({ light }) => Math.max(...light);
const shownOf = (light) => brightnessOf(light) * glowShare(light.inner);
const innersOf = (lights) =>
  lights.some(({ inner }) => inner > 0) ? lights.map(({ inner = 0 }) => round4(inner)) : null;

function aimOf(rotation, frame) {
  const aim = rowOf(multiply(compose(undefined, rotation), frame), 2);
  const length = lengthOf(aim);
  return length > 0 ? aim.map((value) => value / length) : null;
}

function half(bits) {
  const exponent = (bits >> 10) & 31;
  const fraction = bits & 1023;
  const size =
    exponent === 0 ? (fraction / 1024) * 2 ** -14 : 2 ** (exponent - 15) * (1 + fraction / 1024);
  return bits >> 15 ? -size : size;
}

export function profileSamples(bytes) {
  const wide = bytes.length >= DDS_HEADER ? bytes.readUInt32LE(16) : 0;
  if (
    bytes.toString('latin1', 0, 4) !== 'DDS ' ||
    bytes.readUInt32LE(84) !== R16F ||
    wide < 2 ||
    bytes.length < DDS_HEADER + wide * 2
  )
    throw new Error('a light profile that is not a row of 16-bit floats');
  return Array.from({ length: PROFILE_SAMPLES }, (_, i) => {
    const texel = Math.round((i / (PROFILE_SAMPLES - 1)) * (wide - 1));
    return round4(Math.max(0, half(bytes.readUInt16LE(DDS_HEADER + texel * 2))));
  });
}

const noiseOf = ({ noiseAmplitude = 0, noiseFrequency, noiseOctaves }) => ({
  noiseAmplitude,
  noiseFrequency,
  noiseOctaves,
});
const NOISE_DAMPING = 2;
export const noiseSignal = ({ noiseFrequency = 1, noiseOctaves = 1 }) => [
  'noise',
  ['*', 't', noiseFrequency],
  NOISE_DAMPING,
  NOISE_DAMPING,
  noiseOctaves,
];
const noisy = (light) =>
  light.noiseAmplitude ? { offset: 0, terms: [[noiseSignal(light), 1 / NOISE_MEAN]] } : null;
const waved = (wave) => (wave ? { wave } : {});

const LEAST_SWING = 0.05;
export function waveOf(light, live, reach, held) {
  const noise = light.noiseAmplitude ? noiseSignal(light) : null;
  const table = tabled([...live.map(({ signal }) => signal), ...(noise ? [noise] : [])]);
  if (table.length === 0 || !(held > 0)) return null;
  const loud = noise && signalAt(noise);
  const levels = SAMPLE_TIMES.map((time) => {
    const now = { ...light };
    if (loud) now.noiseAmplitude *= loud(time) / NOISE_MEAN;
    setAt(live.map((one) => ({ ...one, target: now })), time);
    return Math.max(...shining(now, reach).light);
  });
  if (Math.max(...levels) - Math.min(...levels) < LEAST_SWING * held) return null;
  const fit = fitted(levels, table);
  if (!fit) return { unread: true };
  return { offset: fit.offset / held, terms: [[fit.signal, fit.scale / held]] };
}

export function joinedWave(one, other) {
  if (!one.wave && !other.wave) return {};
  const whole = brightnessOf(one) + brightnessOf(other);
  const terms = new Map();
  let offset = 0;
  for (const lit of [one, other]) {
    const share = brightnessOf(lit) / whole;
    const wave = lit.wave ?? { offset: 1, terms: [] };
    offset += wave.offset * share;
    for (const [signal, scale] of wave.terms) {
      const key = JSON.stringify(signal);
      terms.set(key, [signal, scale * share + (terms.get(key)?.[1] ?? 0)]);
    }
  }
  return { wave: { offset, terms: [...terms.values()] } };
}

export const wavesOf = (lights) =>
  lights.flatMap(({ wave }, i) => (wave ? [[i, wave.offset, wave.terms]] : []));

export const glowing = (inner) => (inner > 0 ? { inner } : {});

export function shining(
  {
    color = BLACK,
    brightness = 1,
    radius = 0,
    innerRadius = 0,
    noiseAmplitude = 0,
    noiseFrequency,
    noiseOctaves,
    scaleBrightness = true,
  },
  reach = OWN_SCALE
) {
  const wide = radius * reach;
  const flicker = noiseAmplitude === 0 ? 1 : NOISE_MEAN * noiseAmplitude;
  const level = brightness * flicker * (scaleBrightness ? wide : 1);
  return {
    radius: wide,
    light: color.slice(0, 3).map((value) => value * level),
    ...glowing(radius > 0 ? innerRadius / radius : 0),
    ...waved(noisy({ noiseAmplitude, noiseFrequency, noiseOctaves })),
  };
}

function sourceValue(binding, time, colors, atRest) {
  const source = binding.sourceObject;
  if (source.unread || (!atRest && source.class === 'Tr2CurveColorMixer'))
    throw new Error(UNREAD_DRIVER);
  if (source.class === INHERITS) {
    const color = colors[binding.sourceAttribute];
    if (!color) throw new Error(`a light of the colour ${binding.sourceAttribute}, which no faction has`);
    return color;
  }
  try {
    return sourceAt(binding, time);
  } catch {
    throw new Error(`a light driven by a ${source.class}`);
  }
}

const DEGREE = Math.PI / 180;
const coneOf = ({ outerAngle = 0, innerAngle = 0 }) =>
  [outerAngle, innerAngle].map((angle) => Math.cos(angle * DEGREE));

const written = (light, binding, time, colors, atRest) =>
  write(
    light,
    binding.destinationAttribute ?? '',
    sourceValue(binding, time, colors, atRest),
    binding.scale ?? 1,
    binding.offset ?? NO_OFFSET
  );

function settled(light, bound, frame, colors, atRest, live) {
  const reach = reachOf(frame);
  const samples = bound.length > 0 ? SAMPLES : 1;
  const sum = { at: [0, 0, 0], radius: 0, light: [0, 0, 0] };
  let glow = 0;
  for (let sample = 0; sample < samples; sample++) {
    const now = { ...light };
    for (const { binding, range } of bound) {
      const time = range[0] + ((range[1] - range[0]) * (sample + 0.5)) / samples;
      written(now, binding, time, colors, atRest);
    }
    const lit = shining(now, reach);
    const at = placedIn(now.position ?? ORIGIN, frame);
    sum.radius += lit.radius / samples;
    glow += ((lit.inner ?? 0) * lit.radius) / samples;
    for (let axis = 0; axis < 3; axis++) {
      sum.at[axis] += at[axis] / samples;
      sum.light[axis] += lit.light[axis] / samples;
    }
  }
  Object.assign(sum, glowing(sum.radius > 0 ? glow / sum.radius : 0));
  const wave = live && waveOf(light, live, reach, brightnessOf(sum));
  Object.assign(sum, wave?.unread ? { unmoved: true } : waved(wave));
  const { lightProfilePath: profile } = light;
  const cone = light.class === SPOT || light.isSpotlight === true;
  if (!profile && !cone) return sum;
  const aim = aimOf(light.rotation ?? [0, 0, 0, 1], frame);
  if (!aim) return sum;
  return {
    ...sum,
    aim,
    ...(profile ? { profile } : {}),
    ...(cone ? { spread: coneOf(light) } : {}),
  };
}

const partsOf = (root) => everyNode(root, (node) => (node.objects ?? []).filter(Boolean));
const holdsLights = (node) => partsOf(node).some((part) => (part.lights ?? []).length > 0);

function restDrivers(nodes, played, held) {
  const actions = nodes
    .flatMap((node) => node.controllers ?? [])
    .filter(Boolean)
    .flatMap((controller) => restActions(controller, held))
    .map(({ action }) => action);
  const plays = [
    ...played,
    ...actions.filter((action) => action.class === 'Tr2ActionPlayCurveSet'),
  ];
  const steered = new Set(
    actions.flatMap((action) =>
      (action.curveSet?.bindings ?? []).map((binding) => binding?.destinationObject)
    )
  );
  const every = nodes.flatMap((node) => node.curveSets ?? []).filter(Boolean);
  const sets = every
    .filter((set) => !set.unread)
    .map((set) => ({
      ...set,
      curves: (set.curves ?? []).filter(Boolean),
      bindings: (set.bindings ?? []).filter(Boolean),
    }));
  const ranges = new Map(sets.map((set) => [set, playedRange(set, plays)]));
  const owners = new Map(
    sets.toReversed().flatMap((set) => set.curves.map((curve) => [curve, set]))
  );
  const bound = sets.flatMap((set) => {
    const own = ranges.get(set);
    if (!own) return [];
    return set.bindings
      .filter((binding) => binding.sourceObject)
      .map((binding) => ({
        binding,
        range: ranges.get(owners.get(binding.sourceObject)) ?? own,
      }));
  });
  const bindings = sets.flatMap((set) => set.bindings);
  return {
    bound,
    steered,
    blind: every.length > sets.length || bindings.some((binding) => binding.unread),
    sourceless: new Set(
      bindings
        .filter((binding) => !binding.sourceObject)
        .map((binding) => binding.destinationObject)
    ),
  };
}

function lightPart(index, states, parts, part, frame) {
  if (!rides(index, states)) return part;
  const own = onShipFrame(frame) ? (parts?.[index] ?? 0) : 0;
  return own > 0 && (part === 0 || part === own) ? own : null;
}

const tagged = (lit, part) => (part > 0 ? { ...lit, part } : lit);

function coloredIn(light, colors) {
  const color = light.class === FACTION_LIGHT && colors[COLOR_TYPE_NAMES[light.factionColor]];
  return color ? { ...light, color: saturated(color, light.saturation ?? 1) } : light;
}

function restLight(light, drivers, frame, colors, states, atRest, live) {
  const { bound, steered, blind, sourceless } = drivers;
  if (!light || light.unread) throw new Error('a light it could not read');
  if (blind || sourceless.has(light)) throw new Error(UNREAD_DRIVER);
  const own = bound.filter(({ binding }) => binding.destinationObject === light);
  if (!atRest && (steered.has(light) || own.some(({ binding }) => steered.has(binding))))
    throw new Error('a light driven by what the ship does');
  const waves = live && (live.get(light) ?? []);
  return settled(coloredIn(light, colors), own, frame, colors, atRest, waves);
}

export function restLights(
  root,
  placement = {},
  played = [],
  colors = {},
  states,
  atRest = false,
  parts,
  held,
  live
) {
  const drivers = restDrivers(partsOf(root), played, held);
  const lights = [];
  const skipped = new Set();
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent, carried = 0) => {
    if (hidden(node)) return;
    if (node.unread) {
      skipped.add('whatever a part of its file that is not read lights');
      return;
    }
    const local = localOf(node);
    const frame = multiply(local, parent);
    const { part } = rideOf(node, states, parts, carried, frame);
    if (part === null || ridden(node, states).length > 0) {
      if (holdsLights(node)) skipped.add('a light on a part that turns');
      return;
    }
    for (const light of node.lights ?? []) {
      try {
        const own = lightPart(light?.boneIndex, states, parts, part, frame);
        if (own === null) throw new Error('a light on a moving part');
        const { unmoved, ...lit } = restLight(light, drivers, frame, colors, states, atRest, live);
        if (unmoved) skipped.add('the change of a light it could not follow, held at its mean');
        if (((light.flags ?? LIGHTS_SURFACES) & LIGHTS_SURFACES) === 0) continue;
        if (lit.radius > 0 && brightnessOf(lit) > 0) lights.push(tagged(lit, own));
      } catch (error) {
        skipped.add(error.message);
      }
    }
    for (const child of node.objects ?? []) if (child) walk(child, frame, part);
  };
  walk(placed, IDENTITY);
  return { lights, skipped: [...skipped] };
}

const itemPart = (index, states, parts) => lightPart(index, states, parts, 0, IDENTITY);

const INNER_SCALE = 1;
export const attachedReach = (light, scale, outerScale = OUTER_SCALE) => ({
  radius: (light.outerScaleMultiplier ?? outerScale) * scale,
  innerRadius: (light.innerScaleMultiplier ?? INNER_SCALE) * scale,
});

const engineGain = (item) => (item.boosterGainInfluence ? BOOSTER_ALWAYS_ON : 1);

function hazeSkipReason(item, light, states, parts) {
  if (item.unreadable || !light || light.unreadable) return 'a haze light it could not read';
  if (itemPart(item.boneIndex, states, parts) === null) return 'a haze light on a moving part';
  return null;
}

const setPart = (set, item, states, parts) =>
  set.skinned === true ? itemPart(item.boneIndex ?? 0, states, parts) : 0;

function spriteLightSkipReason(set, item, states, parts) {
  if (item.unreadable || item.light.unreadable) return 'a sprite light it could not read';
  if (setPart(set, item, states, parts) === null) return 'a sprite light on a moving part';
  return null;
}

export function spriteLights(sets, colors, groups, states, parts) {
  const lights = [];
  const skipped = new Set();
  for (const set of sets.filter(Boolean)) {
    if (!groups.includes(set.visibilityGroup ?? 'primary')) continue;
    for (const item of (set.items ?? []).filter((item) => item?.light)) {
      const name = COLOR_TYPE_NAMES[item.colorType ?? 0];
      const reason = spriteLightSkipReason(set, item, states, parts);
      if (reason) {
        skipped.add(reason);
        continue;
      }
      const { light } = item;
      const tinted = colors[name].slice(0, 3).map((value) => value * (item.intensity?.[0] ?? 1));
      const color = saturated(saturated(tinted, item.saturation?.[0] ?? 1), light.saturation ?? 1);
      const lit = shining({
        color,
        brightness: light.intensity ?? 1,
        ...attachedReach(light, item.minScale?.[0] ?? 1),
        ...noiseOf(light),
      });
      const at = (item.position ?? ORIGIN).map(
        (value, axis) => value + (light.translation ?? ORIGIN)[axis]
      );
      if (lit.radius > 0 && brightnessOf(lit) > 0)
        lights.push(tagged({ at, ...lit }, setPart(set, item, states, parts)));
    }
  }
  return { lights, skipped: [...skipped] };
}

export function hazeLights(sets, colors, groups, states, parts) {
  const lights = [];
  const skipped = new Set();
  for (const set of sets) {
    if (!groups.includes(set?.visibilityGroup ?? 'primary')) continue;
    if (!set || set.unreadable) {
      skipped.add('a haze light it could not read');
      continue;
    }
    for (const item of (set.items ?? []).filter(Boolean)) {
      const name = COLOR_TYPE_NAMES[item.colorType ?? 0];
      const frame = compose(undefined, item.rotation, item.position);
      const scale = Math.max(...(item.scaling ?? [1]));
      for (const light of item.lights ?? []) {
        const reason = hazeSkipReason(item, light, states, parts);
        if (reason) {
          skipped.add(reason);
          continue;
        }
        const lit = shining({
          color: saturated(colors[name].slice(0, 3), light.saturation ?? 1),
          brightness: (light.intensity ?? 1) * engineGain(item),
          ...attachedReach(light, scale),
          ...noiseOf(light),
        });
        if (lit.radius > 0 && brightnessOf(lit) > 0)
          lights.push(
            tagged(
              { at: placedIn(light.translation ?? ORIGIN, frame), ...lit },
              itemPart(item.boneIndex, states, parts)
            )
          );
      }
    }
  }
  return { lights, skipped: [...skipped] };
}

function spotlightSkipReason(set, item, states, parts) {
  if (item.unreadable || item.light.unreadable) return 'a spotlight light it could not read';
  if (setPart(set, item, states, parts) === null) return 'a spotlight light on a moving part';
  return null;
}

const DEFAULT_SPOT_TYPE = 12;

export function spotlightLights(sets, colors, groups, states, parts) {
  const lights = [];
  const skipped = new Set();
  for (const set of sets.filter(Boolean)) {
    if (!groups.includes(set.visibilityGroup ?? 'primary')) continue;
    for (const item of (set.items ?? []).filter((item) => item?.light && item.transform)) {
      const name = COLOR_TYPE_NAMES[item.colorType ?? DEFAULT_SPOT_TYPE];
      const reason = spotlightSkipReason(set, item, states, parts);
      if (reason) {
        skipped.add(reason);
        continue;
      }
      const { light, transform: m } = item;
      const scale = [0, 1, 2].map((row) => lengthOf(rowOf(m, row)));
      const axes = [0, 1, 2].map((row) => rowOf(m, row).map((value) => value / scale[row]));
      const offset = light.translation ?? ORIGIN;
      const at = rowOf(m, 3).map(
        (value, axis) =>
          value + offset.reduce((sum, along, row) => sum + along * axes[row][axis], 0)
      );
      const angle = scale[2] > 0 ? Math.atan(Math.max(scale[0], scale[1]) / (2 * scale[2])) : 0;
      const color = saturated(
        colors[name].slice(0, 3),
        (item.saturation?.[0] ?? 1) * (light.saturation ?? 1)
      );
      const lit = shining({
        color,
        brightness: (light.intensity ?? 1) * (item.coneIntensity?.[0] ?? 0) * engineGain(item),
        ...attachedReach(light, scale[2], OWN_SCALE),
        ...noiseOf(light),
      });
      const spread = [light.outerAngleMultiplier ?? 1, light.innerAngleMultiplier ?? 0.5].map(
        (times) => Math.cos(times * angle)
      );
      if (lit.radius > 0 && brightnessOf(lit) > 0)
        lights.push(
          tagged({ at, ...lit, aim: axes[2], spread }, setPart(set, item, states, parts))
        );
    }
  }
  return { lights, skipped: [...skipped] };
}

function hullLightSkipReason(item, states, parts) {
  if (item.unreadable) return 'a light of its own it could not read';
  if (item.texturePath) return 'a light of its own that shows a video';
  if (itemPart(item.boneIndex, states, parts) === null) return 'a light of its own on a moving part';
  return null;
}

export function hullLights(sets, colors, groups, states, parts) {
  const points = [];
  const spots = [];
  const skipped = new Set();
  for (const set of sets) {
    if (!groups.includes(set.visibilityGroup ?? 'primary')) continue;
    for (const item of set.items) {
      const name = COLOR_TYPE_NAMES[item.lightColor ?? 0];
      const reason = hullLightSkipReason(item, states, parts);
      if (reason) {
        skipped.add(reason);
        continue;
      }
      const lit = {
        at: item.position ?? ORIGIN,
        ...shining({ ...item, color: colors[name], brightness: item.brightness ?? 0 }),
      };
      if (!(lit.radius > 0 && brightnessOf(lit) > 0)) continue;
      const part = itemPart(item.boneIndex, states, parts);
      if (item.outerAngle === undefined) points.push(tagged(lit, part));
      else
        spots.push(
          tagged(
            {
              ...lit,
              aim: aimOf(item.rotation, IDENTITY),
              spread: coneOf(item),
            },
            part
          )
        );
    }
  }
  return { points, spots, skipped: [...skipped] };
}

const FADE_MEAN = 0.5;
const VIDEO_USAGES = [2, 3];

export const lightsPlanes = (set) =>
  !set.unreadable && !VIDEO_USAGES.includes(set.usage ?? 0) && set.items.some(litItem);

const litItem = (item) => (item.lights ?? []).length > 0;

function planeSkipReason(item, light, states, parts) {
  if (light.unreadable) return 'a plane light it could not read';
  if (item.boneIndex > 0 && itemPart(item.boneIndex, states, parts) === null)
    return 'a plane light on a moving part';
  return null;
}

export function planeLights(sets, colors, groups, states, parts) {
  const lights = [];
  const skipped = new Set();
  for (const set of sets) {
    if (!groups.includes(set.visibilityGroup ?? 'primary')) continue;
    for (const item of set.items.filter(litItem)) {
      const name = COLOR_TYPE_NAMES[item.colorType ?? 0];
      for (const light of item.lights) {
        const reason = planeSkipReason(item, light, states, parts);
        if (reason) {
          skipped.add(reason);
          continue;
        }
        const tinted = colors[name].slice(0, 3).map((value) => value * (item.intensity?.[0] ?? 1));
        const own = saturated(saturated(tinted, item.saturation?.[0] ?? 1), light.saturation ?? 1);
        const color = saturated(
          own.map((value, i) => value * set.average[i]),
          light.saturation ?? 1
        );
        const lit = shining({
          color,
          brightness: (light.intensity ?? 1) * (item.blinkMode ? FADE_MEAN : 1),
          ...attachedReach(light, Math.max(...(item.scaling ?? [1]))),
          ...noiseOf(light),
        });
        const at = placedIn(
          light.translation ?? ORIGIN,
          compose(undefined, item.rotation, item.position)
        );
        const part = item.boneIndex > 0 ? itemPart(item.boneIndex, states, parts) : 0;
        if (lit.radius > 0 && brightnessOf(lit) > 0) lights.push(tagged({ at, ...lit }, part));
      }
    }
  }
  return { lights, skipped: [...skipped] };
}

export function planeLightEntry(lights, centre, size, cap = POINT_LIGHT_CAP) {
  const joined = joinLights(lights.map((light) => ({ ...light, profile: light.part })));
  const ranked = joined
    .filter((light) => brightnessOf(light) >= POINT_LIGHT_FLOOR)
    .toSorted((a, b) => shownOf(b) - shownOf(a));
  const kept = ranked.slice(0, cap);
  return {
    dropped: ranked.length - kept.length,
    inners: innersOf(kept),
    waves: wavesOf(kept),
    entry: kept.flatMap(({ at, radius, light, part = 0 }) => [
      ...at.map((value, axis) => round5((value - centre[axis]) / size)),
      round5(radius / size),
      ...light.map(round4),
      part,
    ]),
  };
}

function spotCones(kept) {
  const curves = new Map(
    kept.filter(({ curve }) => curve).map(({ profile, curve }) => [profile, curve])
  );
  const held = [...curves.keys()].slice(0, EVERY_PROFILE_CAP);
  if (held.length === 0) return null;
  return {
    profiles: held.map((profile) => curves.get(profile)),
    of: kept.map(({ profile }) => held.indexOf(profile)),
  };
}

export function spotLightEntry(lights, centre, size, cap = POINT_LIGHT_CAP) {
  const ranked = lights
    .filter((light) => brightnessOf(light) >= POINT_LIGHT_FLOOR)
    .toSorted((a, b) => shownOf(b) - shownOf(a));
  const kept = ranked.slice(0, cap);
  return {
    dropped: ranked.length - kept.length,
    faint: lights.length - ranked.length,
    inners: innersOf(kept),
    waves: wavesOf(kept),
    cones: spotCones(kept),
    entry: kept.flatMap(({ at, radius, light, aim, spread, part }) => [
      ...at.map((value, axis) => round5((value - centre[axis]) / size)),
      round5(radius / size),
      ...light.map(round4),
      ...aim.map(round4),
      ...spread.map(round5),
      ...(part ? [part] : []),
    ]),
  };
}

function joinLights(lights) {
  const joined = new Map();
  for (const lit of lights) {
    const place =
      [...lit.at, lit.radius, lit.inner ?? 0, ...(lit.aim ?? [])].map(round4).join() + lit.profile;
    const before = joined.get(place);
    const light = lit.light.map((value, i) => value + (before?.light[i] ?? 0));
    joined.set(place, { ...lit, light, ...(before ? joinedWave(before, lit) : {}) });
  }
  return [...joined.values()];
}

function lightCones(kept, most) {
  const profiles = [...new Set(kept.flatMap(({ profile }) => profile ?? []))];
  const shown = kept.filter(
    ({ profile }) => !profile || profiles.indexOf(profile) < most
  );
  if (!shown.some(({ profile }) => profile)) return { shown, cones: null };
  const curves = new Map(shown.map(({ profile, curve }) => [profile, curve]));
  curves.delete(undefined);
  const order = [...curves.keys()];
  return {
    shown,
    cones: {
      aims: shown.flatMap(({ aim, profile }) =>
        profile ? [...aim.map(round4), order.indexOf(profile)] : [0, 0, 0, -1]
      ),
      profiles: [...curves.values()],
    },
  };
}

export function pointLightEntry(
  lights,
  centre,
  size,
  cap = POINT_LIGHT_CAP,
  mostProfiles = MAX_LIGHT_PROFILES
) {
  const joined = joinLights(lights);
  const ranked = joined
    .filter((light) => brightnessOf(light) >= POINT_LIGHT_FLOOR)
    .toSorted((a, b) => shownOf(b) - shownOf(a));
  const kept = ranked.slice(0, cap);
  const next = ranked[cap];
  const same = (light) => shownOf(light) - shownOf(next) <= SAME * shownOf(next);
  if (next && !same(kept[0])) while (same(kept.at(-1))) kept.pop();
  const { shown, cones } = lightCones(kept, mostProfiles);
  return {
    dropped: ranked.length - kept.length,
    faint: joined.length - ranked.length,
    profiled: kept.length - shown.length,
    cones,
    inners: innersOf(shown),
    waves: wavesOf(shown),
    entry: shown.flatMap(({ at, radius, light }) => [
      ...at.map((value, axis) => round5((value - centre[axis]) / size)),
      round5(radius / size),
      ...light.map(round4),
    ]),
  };
}

function lightLists({ points, spots, planes }, { centre, size }, cap, mostProfiles) {
  const spotted = spotLightEntry(spots, centre, size, cap);
  const planed = planeLightEntry(planes, centre, size, cap);
  const pointed = pointLightEntry(points, centre, size, cap, mostProfiles);
  const ofKind = (field, shown) => {
    const own = Object.entries({ points: pointed[field], spots: spotted[field], planes: planed[field] });
    const kept = own.filter(([, list]) => shown(list));
    return kept.length > 0 ? Object.fromEntries(kept) : null;
  };
  return {
    spotted,
    planed,
    pointed,
    inners: ofKind('inners', (list) => list !== null),
    waves: ofKind('waves', (list) => list.length > 0),
    past: spotted.dropped + planed.dropped + pointed.dropped + pointed.profiled,
  };
}

function everyLight(lit, frame, note) {
  const every = lightLists(lit, frame, EVERY_LIGHT_CAP, EVERY_PROFILE_CAP);
  const profiles = new Set([...lit.points, ...lit.spots].flatMap(({ profile }) => profile ?? []));
  if (every.past > 0 || profiles.size > EVERY_PROFILE_CAP)
    note(`past the ${EVERY_LIGHT_CAP} of a kind or ${EVERY_PROFILE_CAP} light profiles of the full list`);
  return {
    pointLights: every.pointed.entry,
    ...(every.pointed.cones ? { pointCones: every.pointed.cones } : {}),
    spotLights: every.spotted.entry,
    ...(every.spotted.cones ? { spotCones: every.spotted.cones } : {}),
    planeLights: every.planed.entry,
    ...(every.inners ? { lightInners: every.inners } : {}),
    ...(every.waves ? { lightWaves: ownWaves(every.waves) } : {}),
  };
}

export function moreLightLists(rest, sieged) {
  const more = {};
  for (const [hull, factions] of Object.entries(rest))
    for (const [faction, own] of Object.entries(factions)) {
      const held = sieged[hull]?.[faction] ?? own;
      if (!own.past && !held.past) continue;
      const changes = JSON.stringify(held.lights) !== JSON.stringify(own.lights);
      more[`${hull}__${faction}`] = { ...own.lights, ...(changes ? { siege: held.lights } : {}) };
    }
  return more;
}

export async function curvedLights(reader, lights, note) {
  const curved = async (light) => {
    if (!light.profile) return [light];
    try {
      return [{ ...light, curve: await reader.profile(light.profile) }];
    } catch (error) {
      note(error.message);
      return [];
    }
  };
  return (await Promise.all(lights.map(curved))).flat();
}

export async function pickPointLights({
  reader,
  picks,
  types,
  factionGroups,
  factionColors,
  bones = {},
  parts = {},
  lamps = {},
  held,
}) {
  const riders = {};
  const pointLights = {};
  const pointCones = {};
  const spotLights = {};
  const spotConesOf = {};
  const planeSetLights = {};
  const lightInners = {};
  const lightWaves = {};
  const everyLights = {};
  const left = new Map();
  const note = (what, hull) => left.set(what, (left.get(what) ?? new Set()).add(hull));
  for (const [hull, pick] of Object.entries(picks)) {
    const factions = new Set(types.filter(([name]) => name === hull).map(([, faction]) => faction));
    for (const faction of factions) {
      const colors = factionColors[faction];
      const groups = factionGroups[faction] ?? [];
      if (!colors) {
        note(`the faction ${faction} has no colours`, hull);
        continue;
      }
      const riding = [];
      const still = (lights) => {
        riding.push(...lights.filter((light) => light.part));
        return lights.filter((light) => !light.part);
      };
      const haze = hazeLights(pick.haze, colors, groups, bones[hull], parts[hull]);
      const sprites = spriteLights(pick.sprites ?? [], colors, groups, bones[hull], parts[hull]);
      const spots = spotlightLights(pick.spots ?? [], colors, groups, bones[hull], parts[hull]);
      const own = hullLights(pick.lamps ?? [], colors, groups, bones[hull], parts[hull]);
      for (const part of [...spots.skipped, ...own.skipped]) note(part, hull);
      const found = still([...haze.lights, ...sprites.lights, ...own.points]);
      for (const part of [...haze.skipped, ...sprites.skipped]) note(part, hull);
      const smart = await curvedLights(reader, lamps[hull]?.[faction] ?? [], (what) => note(what, hull));
      const aimed = [...still([...spots.lights, ...own.spots]), ...smart];
      for (const set of pick.sets) {
        if (!groups.includes(set.visibilityGroup)) continue;
        if (set.unreadable) {
          note('a child set could not be read', hull);
          continue;
        }
        for (const item of set.items) {
          try {
            const { lights, skipped } = await reader.lights(
              pick.controllers,
              item,
              colors,
              bones[hull],
              parts[hull],
              held
            );
            for (const light of still(await curvedLights(reader, lights, (what) => note(what, hull))))
              (light.spread ? aimed : found).push(light);
            for (const part of skipped) note(part, hull);
          } catch (error) {
            note(error.message, hull);
          }
        }
      }
      const planes = planeLights(
        pick.planes ?? [],
        colors,
        groups,
        bones[hull],
        parts[hull]
      );
      for (const part of planes.skipped) note(part, hull);
      const lit = { points: found, spots: aimed, planes: planes.lights };
      const lists = lightLists(lit, pick);
      const { entry, cones, faint } = lists.pointed;
      if (lists.spotted.entry.length > 0) (spotLights[hull] ??= {})[faction] = lists.spotted.entry;
      if (lists.spotted.cones) (spotConesOf[hull] ??= {})[faction] = lists.spotted.cones;
      if (lists.planed.entry.length > 0) (planeSetLights[hull] ??= {})[faction] = lists.planed.entry;
      if (lists.inners) (lightInners[hull] ??= {})[faction] = lists.inners;
      if (lists.waves) (lightWaves[hull] ??= {})[faction] = lists.waves;
      if (entry.length > 0) (pointLights[hull] ??= {})[faction] = entry;
      if (cones) (pointCones[hull] ??= {})[faction] = cones;
      if (faint + lists.spotted.faint > 0) note(`too faint to show, under a level of ${POINT_LIGHT_FLOOR}`, hull);
      (everyLights[hull] ??= {})[faction] = {
        past: lists.past > 0,
        lights: everyLight(lit, pick, (what) => note(what, hull)),
      };
      if (riding.length > 0) (riders[hull] ??= {})[faction] = riding;
    }
  }
  return {
    riders,
    pointLights,
    pointCones,
    spotLights,
    spotCones: spotConesOf,
    planeLights: planeSetLights,
    lightInners,
    lightWaves,
    everyLights,
    problems: [...left].map(
      ([what, names]) => `point lights left out on ${listed([...names])}: ${what}`
    ),
  };
}

export function unflownProblems(what, names, flown) {
  const lost = names.filter((name) => !flown.has(name));
  if (lost.length === 0) return [];
  return [`${what} are switched off for ${lost.join(', ')}, which no ship flies: check the name`];
}

const five = (value) => Number(value.toPrecision(5));

export function wavesEntry(looks) {
  const list = signalList();
  const written = Object.fromEntries(
    Object.entries(looks).map(([hull, factions]) => [
      hull,
      Object.fromEntries(
        Object.entries(factions).map(([faction, kinds]) => [
          faction,
          Object.fromEntries(
            Object.entries(kinds).map(([kind, waves]) => [
              kind,
              waves.map(([light, offset, terms]) => [
                light,
                five(offset),
                ...terms.flatMap(([signal, scale]) => [list.index(signal), five(scale)]),
              ]),
            ])
          ),
        ])
      ),
    ])
  );
  return { signals: list.signals, looks: written };
}

export function ownWaves(kinds) {
  if (!kinds) return undefined;
  const { signals, looks } = wavesEntry({ own: { own: kinds } });
  return { signals, ...looks.own.own };
}
