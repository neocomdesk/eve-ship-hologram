import { parseEffectParts, PARTICLE_CLASSES } from './hologramEffectFile.mjs';
import { effectEntry, flaresByProfile } from './hologramEffectEntry.mjs';
import { THIRD_MAP_LEVEL } from './hologramEffectLayers.mjs';
import { scalarAt, sourceAt, write } from './hologramEffects.mjs';
import { movesOf, sampledDraws, writtenSamples } from './hologramPlayed.mjs';
import { round5 } from './hologramSkins.mjs';
import { FIRING_CLASSES } from './hologramWeapons.mjs';
import { BEAM_REACH, BEAM_PLACES } from '../../src/beamPlaces.ts';

const CAMERA = 'EveCameraFxAttributes';
const LENGTH = 'TriFloat';
const MOST_PASSES = 8;
const STEP = 0.1;
const OLD_STEP = 0.25;
const INSTANT = 0.001;
const CYCLES = 1;
const HELD = 0;
const LONGEST_OPENING = 6;
const WAVE_STEPS = 8;
const FLARE_ROW = 20;
const CLAMPED = 3;
const BILLBOARD = 'EveChildModifierBillboard2D';
const FACES_EYE = 'EveChildModifierBillboard3D';
const SRT = 'EveChildModifierSRT';
const QUARTER = Math.SQRT1_2;
const FACING_CAMERA = [1, 3];

export const BEAM_CLASSES = {
  ...FIRING_CLASSES,
  Tr2Effect: { ...PARTICLE_CLASSES.Tr2Effect, samplerOverrides: 'samplers' },
  [LENGTH]: { name: 'string', value: 'float' },
  EveStretch: {
    name: 'string',
    source: 'object',
    dest: 'object',
    sourceObject: 'object',
    destObject: 'object',
    stretchObject: 'object',
    moveObject: 'object',
    curveSets: 'list',
    length: 'object',
    progressCurve: 'object',
    display: 'bool',
    useCurveLod: 'bool',
    sourceLights: 'list',
    destLights: 'list',
  },
  EveStretch3: {
    name: 'string',
    display: 'bool',
    source: 'object',
    dest: 'object',
    sourceObject: 'object',
    destObject: 'object',
    stretchObject: 'object',
    moveObject: 'object',
    moveProgression: 'object',
    length: 'object',
    controllers: 'list',
    curveSets: 'list',
    dynamicBindings: 'list',
    audio: 'object',
    stretchAudio: 'object',
  },
  EveTransform: {
    name: 'string',
    display: 'bool',
    modifier: 'uint',
    translation: 3,
    rotation: 4,
    scaling: 3,
    children: 'list',
    curveSets: 'list',
    mesh: 'object',
    particleEmitters: 'list',
    particleSystems: 'list',
    observers: 'list',
    overrideBoundsMin: 3,
    overrideBoundsMax: 3,
    hideOnLowQuality: 'bool',
    useLodLevel: 'bool',
  },
};

const UNCHARGED = 'None';
const PLAYED = {
  Firing_CS: () => null,
  play_start: () => null,
  play_loop: () => null,
  Waste_CS: () => 0,
  Jump_CS: () => 0,
  Charge_CS: ({ ranges = [] }) => ranges.find(({ name }) => name === UNCHARGED)?.startTime ?? 0,
};

function partsOf(root) {
  const seen = new Set();
  const visit = (part) => {
    if (typeof part !== 'object' || part === null || seen.has(part)) return;
    seen.add(part);
    Object.values(part).forEach(visit);
  };
  visit(root);
  return [...seen];
}

export const setsOf = (root) =>
  partsOf(root).filter(
    ({ class: kind, name, playOnLoad }) =>
      kind === 'TriCurveSet' && (playOnLoad !== false || name in PLAYED)
  );

export function applied(sets, { time, distance }) {
  for (let pass = 0; pass < MOST_PASSES; pass++) {
    let changed = false;
    for (const set of sets)
      for (const binding of set.bindings ?? []) {
        const { sourceObject: source, destinationObject: target, destinationAttribute } = binding;
        if (!source || source.unread || !target || !destinationAttribute) continue;
        const value =
          source.class === CAMERA
            ? distance
            : source.class === LENGTH
              ? source.value
              : sourceAt(binding, (PLAYED[set.name]?.(set) ?? time) * (set.scale ?? 1));
        const before = target[destinationAttribute.split('.')[0]];
        write(target, destinationAttribute, value, binding.scale ?? 1, binding.offset ?? [0, 0, 0, 0]);
        const after = target[destinationAttribute.split('.')[0]];
        changed ||= String(before) !== String(after);
      }
    if (!changed) return;
  }
}

function clampedMasks(root) {
  for (const part of partsOf(root)) {
    const clamps = (part.samplerOverrides ?? []).some(
      ({ name, across, up }) => name === 'MaskMapSampler' && across === CLAMPED && up === CLAMPED
    );
    if (clamps) part.options = [...(part.options ?? []), ['MASK_TEXTURE_SAMPLING', 'CLAMP']];
  }
}

const SCROLL = /^TextureScroll/;
const OFFSET = /^value\.([zw])$/;
const SPEED_OF = { z: 0, w: 1 };

function wrapSpeed(curve) {
  const { keys = [], extrapolationAfter, timeScale = 1 } = curve ?? {};
  if (extrapolationAfter !== CYCLES || keys.length !== 2) return null;
  const [from, to] = keys;
  const [length, rise] = [to.time - from.time, to.value - from.value];
  const middle = scalarAt({ keys }, (from.time + to.time) / 2);
  const straight = Math.abs(middle - (from.value + to.value) / 2) < 1e-4;
  return length > 0 && straight && Math.abs(rise) === 1 ? rise / length / timeScale : null;
}

function steadyScrolls(set) {
  set.bindings = (set.bindings ?? []).filter((binding) => {
    const { sourceObject, destinationObject: scroll, destinationAttribute, scale = 1 } = binding;
    const [, part] = OFFSET.exec(destinationAttribute ?? '') ?? [];
    const speed = wrapSpeed(sourceObject);
    if (!part || speed === null || !Number.isInteger(scale) || !SCROLL.test(scroll?.name)) return true;
    scroll.value = [...(scroll.value ?? [0, 0, 0, 0])];
    scroll.value[SPEED_OF[part]] += speed * scale * (set.scale ?? 1);
    return false;
  });
}

const cycling = (set) => {
  const bound = new Set((set?.bindings ?? []).map(({ sourceObject }) => sourceObject));
  return [...bound]
    .flatMap((curve) => [curve, ...(curve?.inputs ?? [])])
    .filter((curve) => curve?.extrapolationAfter === CYCLES && curve.keys?.length > 1);
};

const jumps = (sets) =>
  sets.some((set) => cycling(set).some(({ keys }) => keys.every(({ interpolation = 0 }) => interpolation === HELD)));

function modern(node) {
  if (node.class !== 'EveTransform') return node;
  const { modifier, mesh } = node;
  return {
    ...node,
    class: mesh ? 'EveChildMesh' : 'EveChildContainer',
    useSRT: true,
    ...(mesh && FACING_CAMERA.includes(modifier)
      ? { transformModifiers: [{ class: BILLBOARD }] }
      : {}),
  };
}

export function shownNode(node, objects) {
  const own = modern(node);
  const modifiers = own.transformModifiers ?? [];
  const placed = modifiers.find((modifier) => modifier.class === SRT);
  if (!placed || !modifiers.some((modifier) => modifier.class === FACES_EYE)) return { ...own, objects };
  const { scaling, rotation, translation } = placed;
  return {
    class: 'EveChildContainer',
    display: own.display,
    scaling: own.scaling,
    rotation: own.rotation,
    translation: own.translation,
    transformModifiers: modifiers.filter((modifier) => modifier !== placed),
    objects: [
      { ...own, transformModifiers: [], useSRT: true, scaling, rotation, translation, objects },
    ],
  };
}

const holding = (object, placing) => ({
  class: 'EveChildContainer',
  objects: [{ class: 'EveChildContainer', ...placing, objects: [object] }],
});

export const TURRET_PLACINGS = {
  muzzle: { rotation: [-QUARTER, 0, 0, QUARTER] },
  span: { rotation: [0, 1, 0, 0], translation: [0, 0, 0.5] },
  end: { rotation: [QUARTER, 0, 0, QUARTER] },
};
const MODULE_PLACINGS = { ...TURRET_PLACINGS, span: { translation: [0, 0, 0.5] } };
const TURRET = { phased: phasesOf, placings: TURRET_PLACINGS };

const OBJECTS = { muzzle: 'sourceObject', span: 'stretchObject', end: 'destObject' };

const rowTimes = (from, to, step) => {
  const steps = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: steps + 1 }, (_, i) => round5(from + ((to - from) * i) / steps));
};

const lastKeyOf = (curves) =>
  Math.max(0, ...curves.flatMap(({ keys = [] }) => keys.map(({ time }) => time)));

const heldSteps = (times, step) =>
  times.flatMap((time, i) => (i === times.length - 1 ? [time] : [time, round5(time + step - INSTANT)]));

const firesOnce = (stretches) =>
  partsOf(stretches).some(
    ({ class: kind, path, value }) =>
      kind === 'Tr2ActionSetValue' && path === 'IsFiring' && value === '0'
  );

export function phasesOf(stretches, sets) {
  const firing = sets.find(({ name }) => name === 'Firing_CS');
  if (firing) {
    const range = (wanted) => {
      const found = firing.ranges?.find(({ name }) => name === wanted);
      if (!found) throw new Error(`its curves lack the range ${wanted}`);
      return [found.startTime ?? 0, found.endTime ?? 0].map(round5);
    };
    const [start, stop] = [range('idle_2_firing'), range('firing_2_idle')];
    if (firesOnce(stretches)) {
      const shot = [start[0], stop[1]];
      const times = rowTimes(...shot, STEP);
      return { start: shot, repeats: true, times: jumps(sets) ? heldSteps(times, STEP) : times };
    }
    return { start, stop, times: [...rowTimes(...start, STEP), ...rowTimes(...stop, STEP)] };
  }
  const loop = sets.find(({ name }) => name === 'play_loop');
  const wave = lastKeyOf(cycling(loop)) / (loop?.scale ?? 1);
  const opening = sets.find(({ name }) => name === 'play_start');
  if (wave > 0) {
    const opened = Math.min(LONGEST_OPENING, lastKeyOf(opening?.curves ?? []));
    const hold = [opened, round5(opened + wave)];
    const times = [...rowTimes(0, opened, STEP), ...rowTimes(...hold, wave / WAVE_STEPS).slice(1)];
    return { start: [0, opened], hold, times };
  }
  const length = lastKeyOf(opening?.curves ?? []);
  if (length > 0) return { start: [0, length], repeats: true, times: rowTimes(0, length, OLD_STEP) };
  return { start: [0, 0], times: [0, 1] };
}

const STRETCHES = ['EveStretch', 'EveStretch3'];

const isStretch = (one) => !!one && !one.unread && STRETCHES.includes(one.class);

const isLit = ({ samples }) =>
  samples.some((layer) => layer?.color.some((value) => value !== 0));

export function beamDraws(effect, arcs = [], { phased, placings } = TURRET) {
  const muzzles = effect?.stretch ?? [];
  const stretches = [...muzzles, ...arcs];
  if (muzzles.length === 0 || !stretches.every(isStretch)) return null;
  clampedMasks(stretches);
  const once = firesOnce(stretches);
  if (once)
    for (const part of partsOf(stretches)) if (part.class === 'Tr2Effect') part.third = true;
  const sets = setsOf(stretches);
  sets.filter(({ name }) => name === 'play_loop').forEach(steadyScrolls);
  const { times, ...phases } = phased(stretches, sets);
  const roots = stretches.flatMap((stretch, at) =>
    Object.entries(OBJECTS).flatMap(([place, name]) => {
      const object = stretch[name];
      if (!object || object.unread) return [];
      if (place === 'end') object.display = true;
      const placing = stretch.class === 'EveStretch' ? placings[place] : {};
      return [{ place: [at < muzzles.length ? at : 0, BEAM_PLACES.indexOf(place)], root: holding(object, placing) }];
    })
  );
  const { near, far, short, long } = BEAM_REACH;
  const moments = [
    { distance: near, length: short },
    { distance: far, length: short },
    { distance: near, length: long },
  ].flatMap((reach) => times.map((time) => ({ ...reach, time })));
  const { layers, flares, skipped } = sampledDraws(
    roots.map(({ root }) => root),
    moments,
    (moment) => {
      for (const { length } of stretches) if (length) length.value = moment.length;
      applied(sets, moment);
    },
    shownNode
  );
  const over = (at) => once && at % times.length === times.length - 1;
  const placed = ({ from, samples }) => ({
    place: roots[from].place,
    samples: samples.map((sample, at) => (over(at) ? null : sample)),
  });
  return {
    phases,
    times,
    stretches: muzzles.length,
    layers: layers.map(placed).filter(isLit),
    flares: flares.map(placed),
    skipped,
  };
}

export const parseBeam = (bytes, arcs = []) =>
  beamDraws(
    parseEffectParts(bytes, BEAM_CLASSES),
    arcs.map((arc) => parseEffectParts(arc, BEAM_CLASSES))
  );

export const thirdMaps = ({ layers }) => [
  ...new Set(layers.flatMap(({ samples }) => samples.flatMap((layer) => layer?.third?.map ?? []))),
];

const GATE_STEPS = 32;

function gateLevel({ from, reach }, rows) {
  const at = Array.from({ length: GATE_STEPS }, (_, i) => from + (reach * (i + 0.5)) / GATE_STEPS);
  const lit = at.map((v) => rows[Math.floor((v - Math.floor(v)) * rows.length) % rows.length]);
  return lit.reduce((sum, level) => sum + level, 0) / GATE_STEPS;
}

export const gated = (draws, levels) => ({
  ...draws,
  layers: draws.layers.map(({ place, samples }) => ({
    place,
    samples: samples.map((layer) => {
      const rows = layer?.third && levels.get(layer.third.map);
      if (!rows) return layer;
      const level = gateLevel(layer.third, rows) / THIRD_MAP_LEVEL;
      return { ...layer, color: layer.color.map((value) => value * level) };
    }),
  })),
});

const SHIP_BOUNDS = { EveStretch: 1.2, EveStretch3: 1 };

function pulseOf(_, sets) {
  const length = round5(lastKeyOf(cycling(sets.find(({ name }) => name === 'play_start'))));
  if (!(length > 0)) throw new Error('it has no pulse');
  return { start: [0, length], repeats: true, times: rowTimes(0, length, STEP) };
}

const MODULE = { phased: pulseOf, placings: MODULE_PLACINGS };

export function shipBeamDraws(stretch) {
  const draws = beamDraws({ stretch: [stretch] }, [], MODULE);
  if (!draws) throw new Error('it is not a stretch the viewer draws');
  const { phases } = draws;
  const paced = stretch.class === 'EveStretch';
  return { ...draws, phases: { ...phases, paced, bounds: SHIP_BOUNDS[stretch.class] } };
}

export const parseShipBeam = (bytes) => shipBeamDraws(parseEffectParts(bytes, BEAM_CLASSES));

const shownOf = ({ samples }) => samples.find(Boolean);

export const beamLayers = ({ layers }) => ({ layers: layers.map(shownOf) });

export const brightened = (draws, peaks) => ({
  ...draws,
  layers: draws.layers.map((track) => ({
    ...track,
    samples: track.samples.map((layer) => {
      const peak = (layer?.maps ?? []).reduce((all, map) => all * (peaks.get(map) ?? 1), 1);
      return peak === 1 ? layer : { ...layer, color: layer.color.map((value) => value * peak) };
    }),
  })),
});

const settled = (rows) =>
  rows.every((row) => row.every((value, i) => value === rows[0][i])) ? [rows[0]] : rows;

const change = (rows, from) =>
  settled(rows.map((row, i) => row.map((value, k) => round5(value - from[i][k]))));

const still = (rows) => rows.every((row) => row.every((value) => value === 0));

function reaching(rows, count) {
  const base = rows.slice(0, count);
  return {
    base,
    far: change(rows.slice(count, 2 * count), base),
    long: change(rows.slice(2 * count), base),
  };
}

function layerMoves(samples, count, meshes, files) {
  const filled = writtenSamples(samples, meshes, files);
  const known = filled[samples.indexOf(shownOf({ samples }))];
  const moves = movesOf(filled, known);
  const written = { now: {}, far: {}, long: {} };
  for (const [name, rows] of Object.entries(moves)) {
    const { base, far, long } = reaching(rows, count);
    written.now[name] = settled(base);
    if (!still(far)) written.far[name] = far;
    if (!still(long)) written.long[name] = long;
  }
  const { now, far, long } = written;
  return {
    moves: now,
    ...(Object.keys(far).length > 0 ? { far } : {}),
    ...(Object.keys(long).length > 0 ? { long } : {}),
  };
}

function flareRow({ list, flare }) {
  const lists = { flares: [], halos: [], turned: [], [list]: [flare] };
  const rows = flaresByProfile(lists.flares, lists.halos, lists.turned, [0, 0, 0], 1);
  const [row] = Object.values(rows).flat();
  return Array.from({ length: FLARE_ROW }, (_, i) => row[i] ?? 0);
}

const LIGHT = [5, 6, 7];

function flareRows(samples) {
  const known = flareRow(shownOf({ samples }));
  const dark = known.map((value, i) => (LIGHT.includes(i) ? 0 : value));
  return samples.map((flare) => (flare ? flareRow(flare) : dark));
}

export function beamEntry({ phases, times, stretches, layers, flares }, meshes, files) {
  const count = times.length;
  const drawn = layers.filter(({ samples }) => samples.some(Boolean));
  const moving = drawn.map(({ place, samples }) => ({
    ...shownOf({ samples }),
    place,
    ...layerMoves(samples, count, meshes, files),
  }));
  const none = { flares: [], halos: [], turned: [], traffic: [], distortion: [] };
  const { entry } = effectEntry({ ...none, layers: moving }, meshes, files, [0, 0, 0], 1);
  return {
    ...phases,
    times,
    count: stretches,
    draws: entry,
    flares: flares
      .filter(({ samples }) => samples.some(Boolean))
      .map(({ place, samples }) => {
        const { base, far, long } = reaching(flareRows(samples), count);
        return {
          place,
          rows: settled(base),
          ...(still(far) ? {} : { far }),
          ...(still(long) ? {} : { long }),
        };
      }),
  };
}
