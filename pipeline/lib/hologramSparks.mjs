import { applied, BEAM_CLASSES, phasesOf, setsOf, TURRET_PLACINGS } from './hologramBeams.mjs';
import { parseEffectParts } from './hologramEffectFile.mjs';
import { compose, IDENTITY, lastKey, multiply, reachOf } from './hologramEffects.mjs';
import { ALPHA_MAP, VOLUME_MAP } from './hologramEffectLayers.mjs';
import {
  GPU_ATLAS,
  GPU_NOISE,
  gpuEmitter,
  lookOf,
  MAX_EMITTER_PARTICLES,
  SPRITE_SHADER,
  spriteEmitter,
  systemOf,
} from './hologramEmitters.mjs';
import { MASK_SHADER } from './hologramFog.mjs';
import { childrenOf, systemSettings } from './hologramParticles.mjs';
import { round4, round5 } from './hologramSkins.mjs';
import { BEAM_PLACES, BEAM_REACH } from '../../src/beamPlaces.ts';

const GPU_EMITTER = /^Tr2Gpu(Unique|Shared)Emitter$/;
const DYNAMIC = 'Tr2DynamicEmitter';
const PARTS = 8;
const BEFORE = 1e-4;
const LOOSE = 0.004;
const GPU_MAPS = [`${GPU_ATLAS}${ALPHA_MAP}`, `${GPU_NOISE}${VOLUME_MAP}`];
const OPENING = 'idle_2_firing';
const HUES = ['color0', 'color1', 'color2', 'color3'];
const DARK = [0, 0, 0, 0];
const OBJECTS = { sourceObject: 'muzzle', destObject: 'end' };
const EMITTERS = { sourceEmitter: 'muzzle', destinationEmitter: 'end' };

const hiding = (node) => node.display === false;

function emittersUnder(root, frame) {
  const found = [];
  const visit = (node, path, parent) => {
    const local =
      node.useSRT === false
        ? (node.localTransform ?? IDENTITY)
        : compose(node.scaling, node.rotation, node.translation);
    const own = multiply(local, parent);
    const here = [...path, node];
    for (const emitter of node.particleEmitters ?? [])
      found.push({ emitter, system: node, path: here, frame: own });
    for (const child of [...childrenOf(node), ...(node.children ?? [])]) visit(child, here, own);
  };
  visit(root, [], frame);
  return found;
}

function sourcesOf(stretch, at) {
  const place = (end) => [at, BEAM_PLACES.indexOf(end)];
  const held = Object.entries(EMITTERS).flatMap(([name, end]) =>
    stretch[name] && !stretch[name].unread
      ? [{ emitter: stretch[name], path: [], frame: IDENTITY, place: place(end) }]
      : []
  );
  const turned = stretch.class === 'EveStretch' ? TURRET_PLACINGS : {};
  const under = Object.entries(OBJECTS).flatMap(([name, end]) => {
    const object = stretch[name];
    if (!object || object.unread) return [];
    const { rotation, translation } = turned[end] ?? {};
    return emittersUnder(object, compose(undefined, rotation, translation)).map((source) => ({
      ...source,
      path: end === 'end' ? source.path.filter((node) => node !== object) : source.path,
      place: place(end),
    }));
  });
  return [...held, ...under];
}

function clockOf(stretches, sets) {
  const last = Math.max(0, ...sets.flatMap(({ bindings = [], scale = 1 }) =>
    bindings.map(({ sourceObject }) => (lastKey(sourceObject) ?? 0) / scale)
  ));
  const firing = sets.find(({ name }) => name === 'Firing_CS');
  const whole = firing && !firing.ranges?.some(({ name }) => name === OPENING);
  if (whole || stretches.every(({ class: name }) => name === 'EveStretch2')) return [[0, last]];
  const { start, hold, stop } = phasesOf(stretches, sets);
  return [start, hold, stop].filter(Boolean);
}

const keysUnder = (curve, seen = new Set()) => {
  if (typeof curve !== 'object' || curve === null || seen.has(curve)) return [];
  seen.add(curve);
  const own = Array.isArray(curve.keys) ? curve.keys.map(({ time }) => time) : [];
  return [...own, ...Object.values(curve).flatMap((part) => keysUnder(part, seen))].filter(Number.isFinite);
};

function timesIn(spans, sets) {
  const keys = sets.flatMap(({ bindings = [], scale = 1 }) =>
    bindings.flatMap(({ sourceObject }) => keysUnder(sourceObject).map((time) => time / scale))
  );
  return spans.flatMap(([from, to]) => {
    const marks = [...new Set([from, ...keys.filter((time) => time > from && time < to), to])].sort((a, b) => a - b);
    return marks.flatMap((mark, i) => {
      const next = marks[i + 1];
      if (next === undefined) return [mark];
      const inner = Array.from({ length: PARTS }, (_, k) => mark + ((next - mark) * k) / PARTS);
      return next - mark > PARTS * BEFORE ? [...inner, next - BEFORE] : [mark];
    });
  });
}

export function leanRows(rows, most) {
  const kept = [0];
  const split = (from, to) => {
    const [first, last] = [rows[from], rows[to]];
    let worst = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const along = last[0] > first[0] ? (rows[i][0] - first[0]) / (last[0] - first[0]) : 0;
      const off = Math.max(
        ...rows[i].slice(1).map((value, k) => Math.abs(value - first[k + 1] - (last[k + 1] - first[k + 1]) * along))
      );
      if (off > worst) [worst, at] = [off, i];
    }
    if (worst <= most) return kept.push(to);
    split(from, at);
    return split(at, to);
  };
  if (rows.length > 1) split(0, rows.length - 1);
  const lean = kept.map((i) => rows[i]);
  const flat = lean.every((row) => row.slice(1).every((value, k) => Math.abs(value - lean[0][k + 1]) <= most));
  return flat ? [lean[0]] : lean;
}

const amount = (rows, from, to) => {
  let sum = 0;
  for (let i = 1; i < rows.length; i++) {
    const [[a, low], [b, high]] = [rows[i - 1], rows[i]];
    const [start, end] = [Math.max(a, from), Math.min(b, to)];
    if (end <= start || b === a) continue;
    const at = (time) => low + ((high - low) * (time - a)) / (b - a);
    sum += ((at(start) + at(end)) / 2) * (end - start);
  }
  return sum;
};

function mostAlive(rows, life) {
  const steady = Math.max(rows.at(0)[1], rows.at(-1)[1]) * life;
  return Math.max(steady, ...rows.map(([time]) => amount(rows, time, time + life)));
}

function spritesOf({ emitter, system, frame }) {
  const { emitters, systems, draws } = systemSettings(system, new Map());
  const row = { systems, frame, kind: 'other' };
  const own = emitters[system.particleEmitters.indexOf(emitter)];
  if (draws.length === 0) return [{ why: 'a particle system with nothing to draw' }];
  return draws.map((draw) => {
    if (![SPRITE_SHADER, MASK_SHADER].some((drawn) => drawn.test(draw.shader ?? '')))
      return { why: `a particle system drawn with ${draw.shader?.split('/').pop() ?? 'no shader'}` };
    const look = lookOf(draw);
    if (look.why) return look;
    const made = spriteEmitter(own, row, look, true);
    const capacity = systemOf(own, row)?.maxParticleCount;
    return made?.emitter
      ? { ...made, most: capacity || undefined, maps: made.maps.map((map) => `${map.toLowerCase()}${ALPHA_MAP}`) }
      : made;
  });
}

const gpuOf = ({ emitter, frame }) => {
  const made = gpuEmitter(emitter, frame);
  const inherit = round4(emitter.inheritVelocity ?? 1);
  return [made?.emitter ? { ...made, emitter: { ...made.emitter, inherit }, maps: GPU_MAPS } : made];
};

const hueOf = (emitter) => HUES.flatMap((name) => emitter[name] ?? DARK);

function sparkOf(source, rows, hues, applyAt) {
  const peak = Math.max(...rows.map(([, rate]) => rate));
  if (!(peak > 0)) return [];
  applyAt(rows.find(([, rate]) => rate === peak)[0]);
  if (!(reachOf(source.frame) > 0)) return [];
  const gpu = GPU_EMITTER.test(source.emitter.class);
  if (!gpu && source.emitter.class !== DYNAMIC) return [{ why: `a ${source.emitter.class}` }];
  const rates = leanRows(rows, peak * LOOSE).map((row) => row.map(round5));
  const tints = gpu ? leanRows(hues, 1e-3).map((row) => row.map(round5)) : [];
  return (gpu ? gpuOf(source) : spritesOf(source)).flatMap((made) => {
    if (!made) return [];
    if (made.why) return [{ why: made.why }];
    const slots = Math.min(
      Math.max(1, Math.ceil(mostAlive(rows, made.lifeMax))),
      made.most ?? MAX_EMITTER_PARTICLES,
      MAX_EMITTER_PARTICLES
    );
    return [
      {
        ...made.emitter,
        place: source.place,
        rate: round5(peak),
        rates,
        slots,
        ...(made.most ? { most: made.most } : {}),
        ...(tints.length < 2 ? {} : { tints }),
        maps: made.maps,
      },
    ];
  });
}

export const parseSparks = (bytes, arcs = []) =>
  sparksOf(
    parseEffectParts(bytes, BEAM_CLASSES),
    arcs.map((arc) => parseEffectParts(arc, BEAM_CLASSES))
  );

export function sparksOf(effect, arcs = []) {
  const muzzles = (effect?.stretch ?? []).filter((stretch) => stretch && !stretch.unread);
  const stretches = [...muzzles, ...arcs];
  const sources = stretches.flatMap((stretch, i) => sourcesOf(stretch, i < muzzles.length ? i : 0));
  if (sources.length === 0) return { sparks: [], skipped: [] };
  const sets = stretches.every(({ class: name }) => name === 'EveStretch2')
    ? stretches.flatMap(({ start, loop }) => [start, loop]).filter((set) => set && !set.unread)
    : setsOf(stretches);
  for (const { length } of stretches) if (length) length.value = BEAM_REACH.short;
  const applyAt = (time) => applied(sets, { time, distance: BEAM_REACH.near, length: BEAM_REACH.short });
  const rates = sources.map(() => []);
  const hues = sources.map(() => []);
  for (const time of timesIn(clockOf(stretches, sets), sets)) {
    applyAt(time);
    sources.forEach(({ emitter, path }, i) => {
      const rate = path.some(hiding) ? 0 : Math.max(0, emitter.rate ?? 0);
      rates[i].push([time, rate]);
      hues[i].push([time, ...hueOf(emitter)]);
    });
  }
  const made = sources.flatMap((source, i) => sparkOf(source, rates[i], hues[i], applyAt));
  return {
    sparks: made.filter(({ why }) => !why),
    skipped: [...new Set(made.flatMap(({ why }) => why ?? []))],
  };
}

export const sparkTextures = (sparks) => [...new Set(sparks.flatMap(({ maps }) => maps))];

export const writtenSparks = (sparks, files) =>
  sparks.flatMap((spark) => {
    const maps = spark.maps.flatMap((map) => files.get(map) ?? []);
    return maps.length === spark.maps.length ? [{ ...spark, maps }] : [];
  });
