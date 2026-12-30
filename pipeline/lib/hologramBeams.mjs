import { parseEffectParts, PARTICLE_CLASSES } from './hologramEffectFile.mjs';
import { effectEntry, flaresByProfile } from './hologramEffectEntry.mjs';
import { sourceAt, write } from './hologramEffects.mjs';
import { movesOf, sampledDraws, writtenSamples } from './hologramPlayed.mjs';
import { round5 } from './hologramSkins.mjs';
import { FIRING_CLASSES } from './hologramWeapons.mjs';
import { BEAM_REACH, BEAM_PLACES } from '../../src/beamPlaces.ts';

const CAMERA = 'EveCameraFxAttributes';
const LENGTH = 'TriFloat';
const MOST_PASSES = 8;
const STEP = 0.1;
const OLD_STEP = 0.25;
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
  },
};

const PLAYED = { Firing_CS: null, play_start: null, play_loop: null, Waste_CS: 0, Charge_CS: 32 };

function setsOf(root) {
  const sets = new Set();
  const seen = new Set();
  const visit = (part) => {
    if (typeof part !== 'object' || part === null || seen.has(part)) return;
    seen.add(part);
    if (part.class === 'TriCurveSet') sets.add(part);
    Object.values(part).forEach(visit);
  };
  visit(root);
  return [...sets].filter(({ name, playOnLoad }) => playOnLoad !== false || name in PLAYED);
}

function applied(sets, { time, distance }) {
  for (let pass = 0; pass < MOST_PASSES; pass++) {
    let changed = false;
    for (const { name, scale = 1, bindings = [] } of sets)
      for (const binding of bindings) {
        const { sourceObject: source, destinationObject: target, destinationAttribute } = binding;
        if (!source || source.unread || !target || !destinationAttribute) continue;
        const value =
          source.class === CAMERA
            ? distance
            : source.class === LENGTH
              ? source.value
              : sourceAt(binding, (PLAYED[name] ?? time) * scale);
        const before = target[destinationAttribute.split('.')[0]];
        write(target, destinationAttribute, value, binding.scale ?? 1, binding.offset ?? [0, 0, 0, 0]);
        const after = target[destinationAttribute.split('.')[0]];
        changed ||= String(before) !== String(after);
      }
    if (!changed) return;
  }
}

function clampedMasks(root) {
  const seen = new Set();
  const visit = (part) => {
    if (typeof part !== 'object' || part === null || seen.has(part)) return;
    seen.add(part);
    const clamps = (part.samplerOverrides ?? []).some(
      ({ name, across, up }) => name === 'MaskMapSampler' && across === CLAMPED && up === CLAMPED
    );
    if (clamps) part.options = [...(part.options ?? []), ['MASK_TEXTURE_SAMPLING', 'CLAMP']];
    Object.values(part).forEach(visit);
  };
  visit(root);
}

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

const OLD_PLACINGS = {
  muzzle: { rotation: [-QUARTER, 0, 0, QUARTER] },
  span: { rotation: [0, 1, 0, 0], translation: [0, 0, 0.5] },
  end: { rotation: [QUARTER, 0, 0, QUARTER] },
};

const OBJECTS = { muzzle: 'sourceObject', span: 'stretchObject', end: 'destObject' };

const rowTimes = (from, to, step) => {
  const steps = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: steps + 1 }, (_, i) => round5(from + ((to - from) * i) / steps));
};

const lastKeyOf = (set) =>
  Math.max(0, ...(set?.curves ?? []).flatMap(({ keys = [] }) => keys.map(({ time }) => time)));

function phasesOf(stretches, sets) {
  const firing = sets.find(({ name }) => name === 'Firing_CS');
  if (firing) {
    const range = (wanted) => {
      const found = firing.ranges?.find(({ name }) => name === wanted);
      if (!found) throw new Error(`its curves lack the range ${wanted}`);
      return [found.startTime ?? 0, found.endTime ?? 0].map(round5);
    };
    const [start, stop] = [range('idle_2_firing'), range('firing_2_idle')];
    return { start, stop, times: [...rowTimes(...start, STEP), ...rowTimes(...stop, STEP)] };
  }
  const length = lastKeyOf(sets.find(({ name }) => name === 'play_start'));
  if (length > 0) return { start: [0, length], repeats: true, times: rowTimes(0, length, OLD_STEP) };
  return { start: [0, 0], times: [0, 1] };
}

export function beamDraws(effect) {
  const stretches = effect?.stretch ?? [];
  const known = ['EveStretch', 'EveStretch3'];
  if (stretches.length === 0 || stretches.some((one) => one.unread || !known.includes(one.class)))
    return null;
  clampedMasks(stretches);
  const sets = setsOf(stretches);
  const { times, ...phases } = phasesOf(stretches, sets);
  const roots = stretches.flatMap((stretch, at) =>
    Object.entries(OBJECTS).flatMap(([place, name]) => {
      const object = stretch[name];
      if (!object || object.unread) return [];
      if (place === 'end') object.display = true;
      const placing = stretch.class === 'EveStretch' ? OLD_PLACINGS[place] : {};
      return [{ place: [at, BEAM_PLACES.indexOf(place)], root: holding(object, placing) }];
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
  const placed = ({ from, samples }) => ({ place: roots[from].place, samples });
  return {
    phases,
    times,
    stretches: stretches.length,
    layers: layers.map(placed),
    flares: flares.map(placed),
    skipped,
  };
}

export const parseBeam = (bytes) => beamDraws(parseEffectParts(bytes, BEAM_CLASSES));

const shownOf = ({ samples }) => samples.find(Boolean);

export const beamLayers = ({ layers }) => ({ layers: layers.map(shownOf) });

const RGBA32F = 116;
const DDS_HEADER = 128;

export function floatPeak(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'DDS ' || bytes.readUInt32LE(84) !== RGBA32F) return 1;
  const texels = bytes.readUInt32LE(12) * bytes.readUInt32LE(16);
  let peak = 1;
  for (let i = 0; i < texels * 4; i++)
    if (i % 4 < 3) peak = Math.max(peak, bytes.readFloatLE(DDS_HEADER + i * 4));
  return peak;
}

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
