import { effectEntry } from './hologramEffectEntry.mjs';
import { effectDraws, lastKey, sourceAt, write } from './hologramEffects.mjs';

const START = 'play_start';
const MOVED = ['frame', 'color', 'fresnel', 'transforms', 'scrolls'];
const PASSES = 3;
const LISTS = [
  'layers',
  'alphaLayers',
  'moreLayers',
  'shadedLayers',
  'insideLayers',
  'cubeLayers',
  'volumeLayers',
];
const NOTHING = { flares: [], halos: [], turned: [], traffic: [], distortion: [] };
const UNLIT = [0, 0, 0];

export function playSet(root) {
  const sets = root.curveSets ?? [];
  const set = sets.find(({ name }) => name === START) ?? sets[0];
  const curves = new Set((set?.bindings ?? []).map(({ sourceObject }) => sourceObject));
  const length = Math.max(0, ...[...curves].filter(Boolean).map(lastKey));
  if (length === 0) throw new Error('it plays no curves');
  return { set, length };
}

export function applyAt(set, time) {
  for (let pass = 0; pass < PASSES; pass++)
    for (const binding of set.bindings ?? []) {
      if (!binding.sourceObject || !binding.destinationObject) continue;
      write(
        binding.destinationObject,
        binding.destinationAttribute ?? '',
        sourceAt(binding, time),
        binding.scale ?? 1,
        binding.offset ?? [0, 0, 0, 0]
      );
    }
}

function branches(node) {
  const alone = node.class === 'EveChildContainer' ? [] : [() => ({ ...node, objects: [] })];
  const below = (node.objects ?? []).flatMap((child) =>
    branches(child).map((take) => () => ({ ...node, objects: [take()] }))
  );
  return [...alone, ...below];
}

const areasOf = (node) => {
  const lists = ['opaqueAreas', 'transparentAreas', 'additiveAreas'];
  return lists.flatMap((list) => (node.mesh?.[list] ?? []).map((area) => ({ list, area })));
};

const leafOf = (node) => (node.objects?.length > 0 ? leafOf(node.objects[0]) : node);

const withLeaf = (node, leaf) =>
  node.objects?.length > 0 ? { ...node, objects: [withLeaf(node.objects[0], leaf)] } : leaf;

function oneArea(branch, { list, area }) {
  const leaf = leafOf(branch);
  const lists = Object.fromEntries(areasOf(leaf).map((other) => [other.list, []]));
  return withLeaf(branch, { ...leaf, mesh: { ...leaf.mesh, ...lists, [list]: [area] } });
}

export function playedDraws(root, step = 0.25) {
  const { set, length } = playSet(root);
  const steps = Math.ceil(length / step - 1e-6);
  const times = Array.from({ length: steps + 1 }, (_, i) => Math.min(length, i * step));
  const container = { class: 'EveChildContainer', objects: root.effectChildren ?? [] };
  const parts = branches(container).flatMap((take) =>
    areasOf(leafOf(take())).map((_, at) => ({ take, at }))
  );
  const skipped = new Set();
  const seen = parts.map(() => []);
  for (const time of times) {
    applyAt(set, time);
    parts.forEach(({ take, at }, i) => {
      const branch = take();
      const drawn = effectDraws(oneArea(branch, areasOf(leafOf(branch))[at]));
      for (const why of drawn.skipped) skipped.add(why);
      seen[i].push(structuredClone(drawn.layers));
    });
  }
  const layers = seen.flatMap((samples) => {
    const most = Math.max(...samples.map((found) => found.length));
    return Array.from({ length: most }, (_, at) => samples.map((found) => found[at] ?? null));
  });
  return { length, times, layers, skipped: [...skipped] };
}

const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

function writtenOne(layer, meshes, files) {
  const { entry } = effectEntry({ ...NOTHING, layers: [layer] }, meshes, files, UNLIT, 1);
  return LISTS.flatMap((list) => entry[list] ?? [])[0];
}

function movesOf(samples, known, meshes, files) {
  const written = samples.map((layer) => layer && writtenOne(layer, meshes, files));
  const lit = written.flatMap((layer, i) => (layer ? [i] : []));
  const filled = written.map((layer, i) => {
    if (layer) return layer;
    const near = lit.reduce((best, at) => (Math.abs(at - i) < Math.abs(best - i) ? at : best));
    const { fresnel, ...rest } = written[near];
    return { ...rest, fresnel: [fresnel[0], 0, fresnel[2]] };
  });
  if (filled.some(({ alpha }) => alpha !== known.alpha)) throw new Error('its opacity is played');
  const moves = {};
  const keep = (name, rows, still) => {
    if (rows.some((row) => !same(row, still))) moves[name] = rows;
  };
  for (const field of MOVED) keep(field, filled.map((layer) => layer[field]), known[field]);
  if (known.volume) keep('tint', filled.map(({ volume }) => volume.tint), known.volume.tint);
  return moves;
}

export function playedEntry({ length, times, layers }, meshes, files) {
  const moving = layers.map((samples) => {
    const shown = samples.find(Boolean);
    const known = writtenOne(shown, meshes, files);
    if (!known) throw new Error('one of its layers lacks a mesh or a texture');
    const moves = movesOf(samples, known, meshes, files);
    return Object.keys(moves).length > 0 ? { ...shown, moves } : shown;
  });
  const { entry } = effectEntry({ ...NOTHING, layers: moving }, meshes, files, UNLIT, 1);
  return { length, times, ...entry };
}
