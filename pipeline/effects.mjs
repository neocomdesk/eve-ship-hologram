import { groupsOf, indicesOf } from './boosters.mjs';
import { parseEffectParts } from './lib/hologramEffectFile.mjs';
import {
  assertDriversRead,
  AT_SPEED,
  effectDraws,
  everyNode,
  IN_WARP,
  progressOf,
  PLAYS,
  playsAt,
  REFERENCE,
  restEffect,
  sourceAt,
  SMART_LIGHT_SET,
  QUAD_MESH,
  quadMesh,
} from './lib/hologramEffects.mjs';
import { unpackFrame, unpackNormal } from './mesh.mjs';
import { profileSamples, restLights } from './lib/hologramPointLights.mjs';
import { enliven, sampled, tabled } from './lib/hologramLive.mjs';
import { liveSignals } from './lib/hologramSignals.mjs';
import { restSmartLights } from './lib/hologramSmartLights.mjs';

const WARP_STEP = 0.25;
const RISE_STEP = 0.25;
const RISE_SAMPLES = 9;
const LIGHTS = ['flares', 'halos', 'turned'];
const litBy = (drawn) => [
  ...LIGHTS.flatMap((list) => drawn[list].flatMap((flare) => flare.light)),
  ...drawn.layers.flatMap((layer) => layer.color ?? []),
];
const NO_SMART_LIGHTS = { flares: [], beams: [], lamps: [], skipped: [] };
function tangentsOf(vertex) {
  if (!vertex.get('Normal')) return unpackFrame(vertex.get('Tangent'));
  return {
    tangent: vertex.get('Tangent')?.slice(0, 3) ?? [1, 0, 0],
    binormal: vertex.get('Binormal')?.slice(0, 3) ?? [0, 1, 0],
  };
}
const attributeOf = (binding) => sourceAt(binding, 0);
const LIGHT = /Light$/;
const UNMOVED = ['unfit', 'blinks', 'changes'];

function animated(known, place, { clocks, colors, drawn }, draw) {
  const { live, still } = liveSignals({ sets: clocks, colors, attributeOf });
  if (live.length === 0) return still.length;
  const table = tabled(live.map(({ signal }) => signal));
  if (table.length === 0) return still.length;
  const { visits, ...lists } = drawn;
  const signals = live.map(({ name, axis, signal }) => [name, axis, signal]);
  const key = JSON.stringify([place, signals, lists]);
  const before = known.get(key);
  if (before) {
    Object.assign(drawn, before.lists);
    return still.length + before.held;
  }
  let held = 0;
  const born = enliven(sampled(draw, live, drawn), table, (what) => {
    if (UNMOVED.includes(what)) held += 1;
  });
  for (const [list, item] of born) lists[list].push(item);
  known.set(key, { lists, held });
  return still.length + held;
}

function lightSignals(sets, colors) {
  const wanted = (target) => LIGHT.test(target.class ?? '');
  return Map.groupBy(liveSignals({ sets, colors, attributeOf, wanted }).live, ({ target }) => target);
}
const black = (path) => path.replace(/\.red$/i, '.black');

const referencesOf = (root) =>
  everyNode(root)
    .flatMap((node) => node.controllers ?? [])
    .filter((controller) => controller.class === REFERENCE && controller.path)
    .map((controller) => controller.path);

export function createEffectReader(open, readGr2) {
  const known = new Map();
  const moved = new Map();
  const profiles = new Map();
  const playedBy = async (path, held) => {
    const bytes = await open(black(path));
    if (!bytes.includes(PLAYS)) return [];
    return playsAt(parseEffectParts(bytes), held);
  };
  const flight = async ({ positions, instances, ...drawn }) => {
    const data = await open(positions);
    if (data.toString('latin1', 84, 88) !== 'r\0\0\0')
      throw new Error('traffic positions that are not one float each');
    const [rows, width] = [data.readUInt32LE(12), data.readUInt32LE(16)];
    const track = Array.from({ length: rows * width }, (_, i) =>
      Number(data.readFloatLE(128 + i * 4).toPrecision(5))
    );
    const [mesh] = readGr2(await open(instances)).get('Meshes');
    const ships = mesh
      .get('PrimaryVertexData')
      .get('Vertices')
      .flatMap((ship) => [...ship.get('Position'), ...ship.get('TextureCoordinates0')])
      .map((value) => Number(value.toPrecision(5)));
    return { ...drawn, track, width, rows, instances: ships };
  };
  const playedAtRest = async (controllers, held) => {
    const keys = controllers.map((path) => {
      const key = JSON.stringify([path, held]);
      if (!known.has(key)) known.set(key, playedBy(path, held));
      return key;
    });
    return (await Promise.all(keys.map((key) => known.get(key)))).flat();
  };
  const settledFile = async (controllers, item, colors, held) => {
    const bytes = await open(black(item.redFilePath));
    const root = parseEffectParts(bytes);
    const played = await playedAtRest([...controllers, ...referencesOf(root)], held);
    try {
      assertDriversRead(root);
      const { clocks } = restEffect(root, played, colors, held);
      return { root, played, atRest: true, clocks };
    } catch {
      return { root: parseEffectParts(bytes), played, atRest: false };
    }
  };
  return {
    async lights(controllers, item, colors, states, parts, held) {
      const { root, played, atRest, clocks } = await settledFile(controllers, item, colors, held);
      const live = atRest ? lightSignals(clocks, colors) : undefined;
      return restLights(root, item, played, colors, states, atRest, parts, held, live);
    },
    profile(path) {
      if (!profiles.has(path)) profiles.set(path, open(path).then(profileSamples));
      return profiles.get(path);
    },
    async smartLights(controllers, item, locatorSets, colors, states, parts) {
      const bytes = await open(black(item.redFilePath));
      if (!bytes.includes(SMART_LIGHT_SET)) return NO_SMART_LIGHTS;
      const drawn = async (held) => {
        const { root, atRest } = await settledFile(controllers, item, colors, held);
        const warping = held !== undefined;
        return restSmartLights(root, item, locatorSets, colors, states, parts, warping, atRest);
      };
      return { ...(await drawn()), warp: await drawn(IN_WARP) };
    },
    async draws(controllers, item, colors, states, parts, held) {
      const root = parseEffectParts(await open(black(item.redFilePath)));
      const played = await playedAtRest([...controllers, ...referencesOf(root)], held);
      assertDriversRead(root);
      const { lacking, clocks } = restEffect(root, played, colors, held);
      const drawn = effectDraws(root, item, states, parts);
      const place = [item, states, parts];
      const flickers = animated(moved, place, { clocks, colors, drawn }, () =>
        effectDraws(root, item, states, parts)
      );
      const uncoloured = lacking.map((name) => `the colour ${name}, which no faction has`);
      const traffic = [];
      const unread = [];
      for (const one of drawn.traffic) {
        try {
          traffic.push(await flight(one));
        } catch (error) {
          unread.push(error.message);
        }
      }
      const skipped = [...drawn.skipped, ...uncoloured, ...unread];
      return { ...drawn, traffic, skipped, flickers };
    },
    async warpTiming(controllers, item, colors) {
      const bytes = await open(black(item.redFilePath));
      const root = () => parseEffectParts(bytes);
      const first = root();
      const paths = [...controllers, ...referencesOf(first)];
      const [fast, warp] = await Promise.all(
        [AT_SPEED, IN_WARP].map((held) => playedAtRest(paths, held))
      );
      const ranges = everyNode(first)
        .flatMap((node) => node.curveSets ?? [])
        .flatMap((set) => set.ranges ?? []);
      const lit = (played, held, moment) => {
        const read = root();
        restEffect(read, played, colors, held, moment);
        return litBy(effectDraws(read, item));
      };
      const from = lit(fast, AT_SPEED);
      const to = lit(warp, IN_WARP);
      const timed = (name) => {
        const range = ranges.find((other) => other.name === name);
        if (!range) return null;
        const length = (range.endTime ?? 0) - (range.startTime ?? 0);
        const samples = Array.from({ length: Math.ceil(length / WARP_STEP) + 1 }, (_, i) =>
          progressOf(from, to, lit(warp, IN_WARP, { range: name, at: i * WARP_STEP }))
        );
        return samples.every((value) => value !== null) ? samples : null;
      };
      const into = timed('Normal2Warp');
      const outOf = timed('Warp2Normal');
      const stopped = lit(await playedAtRest(paths), undefined);
      const rising = Array.from({ length: RISE_SAMPLES }, (_, i) =>
        progressOf(stopped, from, lit(fast, { speed: i * RISE_STEP }))
      );
      const rise = rising.every((value) => value !== null) ? rising : null;
      return into || outOf || rise
        ? {
            ...(into || outOf ? { step: WARP_STEP } : {}),
            ...(into ? { into } : {}),
            ...(outOf ? { outOf } : {}),
            ...(rise ? { rise } : {}),
          }
        : null;
    },
    async mesh(path) {
      if (path === QUAD_MESH) return quadMesh();
      const [mesh] = readGr2(await open(path)).get('Meshes');
      return {
        vertices: mesh
          .get('PrimaryVertexData')
          .get('Vertices')
          .map((vertex) => ({
            position: vertex.get('Position'),
            normal: vertex.get('Normal')?.slice(0, 3) ?? unpackNormal(vertex.get('Tangent')),
            ...tangentsOf(vertex),
            uv: vertex.get('TextureCoordinates0'),
          })),
        indices: indicesOf(mesh),
        groups: groupsOf(mesh).map(({ first, length }) => [first, length]),
      };
    },
  };
}
