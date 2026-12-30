import { flareLive, layerLive, signalList } from './hologramLive.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const EFFECT_VERTEX_CAP = 4096;
export const MORE_VERTEX_CAP = 28672;
const VERTEX_NUMBERS = 8;

export const rowOf = (matrix, row) => matrix.slice(row * 4, row * 4 + 3);

const layerMaps = (layer) => [
  ...layer.maps,
  ...(layer.second?.maps ?? []),
  ...(layer.glass?.maps ?? []),
  ...(layer.motion?.maps ?? []),
  ...(layer.cube?.maps ?? []),
  ...(layer.volume?.maps ?? []),
];

export function effectTextures(draws) {
  return [
    ...new Set(
      draws.flatMap(({ layers, distortion = [], traffic = [], lines = [] }) => [
        ...[...layers, ...distortion].flatMap(layerMaps),
        ...[...traffic, ...lines].map(({ map }) => map),
      ])
    ),
  ];
}

export function effectMeshes(draws) {
  return [
    ...new Set(
      draws.flatMap(({ layers, distortion = [] }) =>
        [...layers, ...distortion].map((layer) => layer.mesh)
      )
    ),
  ];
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
  const known = layers.filter((layer) => !layer.later);
  const blended = known.filter((layer) => layer.alpha !== undefined);
  const later = layers.filter(
    (layer) => layer.later && !layer.shaded && !layer.cube && !layer.volume
  );
  const more = later.filter((layer) => !layer.inside);
  const inside = later.filter((layer) => layer.inside);
  const shaded = layers.filter((layer) => layer.shaded && !layer.cube && !layer.volume);
  const cubed = layers.filter((layer) => layer.cube);
  const volumed = layers.filter((layer) => layer.volume);
  return {
    layers: known.filter((layer) => layer.alpha === undefined).map(written),
    ...(blended.length > 0 ? { alphaLayers: blended.map(written) } : {}),
    ...(more.length > 0 ? { moreLayers: more.map(written) } : {}),
    ...(shaded.length > 0 ? { shadedLayers: shaded.map(written) } : {}),
    ...(inside.length > 0 ? { insideLayers: inside.map(written) } : {}),
    ...(cubed.length > 0 ? { cubeLayers: cubed.map(written) } : {}),
    ...(volumed.length > 0 ? { volumeLayers: volumed.map(written) } : {}),
  };
}

const GENTLE_AT = 19;
const FLARE_ROW = 20;
const PART_AT = 16;

const gentleRow = (row, part = 0) =>
  Array.from({ length: FLARE_ROW }, (_, i) => {
    if (i === GENTLE_AT) return 1;
    return row[i] ?? (i === PART_AT ? part : 0);
  });

const plain = (list) => list.filter((flare) => !flare.gentle);
const gentle = (list) => list.filter((flare) => flare.gentle);

export function flaresByProfile(flares, halos, turned, centre, size) {
  const gleams = [
    ...gentle(flares).map((flare) => gentleRow(flareHead(flare, centre, size), flare.part)),
    ...haloRows(gentle(halos), centre, size).map((row) => gentleRow(row)),
    ...turnedRows(gentle(turned), centre, size).map((row) => gentleRow(row)),
  ];
  const [hard, hazy, skew] = [plain(flares), plain(halos), plain(turned)];
  return {
    flares: hard.map((flare) => flareHead(flare, centre, size)),
    ...(hazy.length > 0 ? { halos: haloRows(hazy, centre, size) } : {}),
    ...(skew.length > 0 ? { turned: turnedRows(skew, centre, size) } : {}),
    ...(gleams.length > 0 ? { gleams } : {}),
  };
}

const writtenHalf = ({ alpha, maps, color, fresnel, transforms, scrolls, drift }, files) => ({
  alpha: round4(alpha),
  maps: maps.map((map) => files.get(map)),
  color: color.map(round4),
  fresnel: fresnel.map(round4),
  transforms: transforms.flat().map(round4),
  scrolls: scrolls.flat().map(round4),
  ...(drift ? { drift: drift.flat().map(round4) } : {}),
});

const writtenGlass = ({ maps, diffuse, fresnel, gloss, glow }, files) => ({
  maps: maps.map((map) => files.get(map)),
  diffuse: diffuse.map(round5),
  fresnel: fresnel.map(round5),
  gloss: gloss.map(round4),
  glow: glow.map(round4),
});

const writtenMotion = ({ maps, atlas, colors, time, clock, flash, ...flags }, files) => ({
  maps: maps.map((map) => files.get(map)),
  atlas: atlas.map(round4),
  colors: colors.map(round4),
  time: round5(time),
  ...flags,
  ...(clock ? { clock } : {}),
  ...(flash ? { flash } : {}),
});

const writtenCube = ({ maps, warp }, files) => ({
  maps: maps.map((map) => files.get(map)),
  warp: warp.map(round4),
});

const writtenVolume = ({ maps, tint, scrolls, center }, files, size) => ({
  maps: maps.map((map) => files.get(map)),
  tint: tint.map(round5),
  scrolls: scrolls.map(round5),
  center: center.map(round5),
  size: round5(size),
});

const triangleSpan = (groups, { first, count }) => {
  const taken = groups.slice(first, first + count);
  return {
    first: (taken[0]?.[0] ?? 0) * 3,
    count: taken.reduce((sum, [, triangles]) => sum + triangles, 0) * 3,
  };
};

function meshTaken({ vertices, indices, groups }, layers, only) {
  if (!only) return { vertices, indices, spans: layers.map((layer) => triangleSpan(groups, layer)) };
  const kept = new Map();
  const packed = [];
  const spans = layers.map((layer) => {
    const { first, count } = triangleSpan(groups, layer);
    const at = packed.length;
    for (const index of indices.slice(first, first + count)) {
      if (!kept.has(index)) kept.set(index, kept.size);
      packed.push(kept.get(index));
    }
    return { first: at, count };
  });
  return { vertices: [...kept.keys()].map((index) => vertices[index]), indices: packed, spans };
}

function meshesTaken(layers, meshes) {
  const known = layers.filter((layer) => !layer.later).map((layer) => layer.mesh);
  const used = [...new Set([...known, ...layers.map((layer) => layer.mesh)])];
  const spans = new Map();
  const taken = used.map((path) => {
    const drawn = layers.filter((layer) => layer.mesh === path);
    const mesh = meshTaken(meshes.get(path), drawn, !known.includes(path));
    drawn.forEach((layer, i) => spans.set(layer, mesh.spans[i]));
    return mesh;
  });
  return { used, taken, spans };
}

const SPECK = 1e-3;

function placedVertices(vertices, size, framed = false) {
  const speck = vertices.every(({ position }) =>
    position.every((value) => Math.abs(value / size) < SPECK)
  );
  const scaled = speck
    ? (value) => Number((value / size).toPrecision(5))
    : (value) => round5(value / size);
  return vertices.flatMap(({ position, normal, tangent, binormal, uv }) => [
    ...position.map(scaled),
    ...normal.map(round4),
    ...(framed ? [...tangent, ...binormal].map(round4) : []),
    ...uv.map(round5),
  ]);
}

const writtenFrame = (frame, centre, size) => [
  ...[0, 1, 2].flatMap((row) => rowOf(frame, row)).map(round5),
  ...rowOf(frame, 3).map((value, axis) => round5((value - centre[axis]) / size)),
];

function distortionEntry(layers, meshes, files, centre, size) {
  const { used, taken, spans } = meshesTaken(layers, meshes);
  return {
    meshes: taken.map(({ vertices, indices }) => ({
      vertices: placedVertices(vertices, size, true),
      indices,
    })),
    layers: layers.map((layer) => ({
      mesh: used.indexOf(layer.mesh),
      ...spans.get(layer),
      facing: Number(layer.facing),
      maps: layer.maps.map((map) => files.get(map)),
      frame: writtenFrame(layer.frame, centre, size),
      factors: layer.factors.map(round4),
      fresnel: layer.fresnel.map(round4),
      transforms: layer.transforms.flat().map(round4),
      scrolls: layer.scrolls.flat().map(round4),
      ...(layer.axis ? { axis: layer.axis.map(round4) } : {}),
      ...(layer.part ? { part: layer.part } : {}),
    })),
  };
}

function writtenTraffic({ traffic = [] }, files, centre, size) {
  const flights = traffic.filter(({ map }) => files.has(map));
  if (flights.length === 0) return {};
  return {
    traffic: flights.map(({ frame, map, later, ...flight }) => ({
      ...flight,
      map: files.get(map),
      frame: writtenFrame(frame, centre, size),
      unit: round5(size),
    })),
  };
}

function writtenLines({ lines = [] }, files, centre, size) {
  const drawn = lines.filter(({ map }) => files.has(map));
  if (drawn.length === 0) return {};
  const scaled = (value) => round5(value / size);
  return {
    lines: drawn.map(({ map, rows }) => ({
      map: files.get(map),
      rows: rows.map(({ across, along, at, segments, width, light, flat }) => [
        ...across.map(scaled),
        ...along.map(scaled),
        ...at.map((value, axis) => scaled(value - centre[axis])),
        segments,
        width,
        ...light.map(round4),
        round4(flat),
      ]),
    })),
  };
}

function writtenLive({ flares, halos = [], turned = [] }, list, centre, size) {
  const lists = [flares, halos, turned];
  const moving = flareLive([...lists.flatMap(plain), ...lists.flatMap(gentle)], list, centre, size);
  return {
    ...(list.signals.length > 0 ? { signals: list.signals } : {}),
    ...(moving.length > 0 ? { flareLive: moving } : {}),
  };
}

const SPARED = ['layers', 'flares', 'halos', 'turned'];
const isSpare = ({ spare, live, light }) =>
  spare !== false && Boolean(spare || (live && light?.every((value) => value <= 0)));

function sparesApart(draws) {
  const spares = {};
  const rest = { ...draws };
  for (const name of SPARED) {
    spares[name] = (draws[name] ?? []).filter(isSpare).map((item) => ({ ...item, spare: false }));
    if (spares[name].length > 0) rest[name] = draws[name].filter((item) => !isSpare(item));
  }
  return [rest, SPARED.some((name) => spares[name].length > 0) ? spares : null];
}

export function effectEntry(given, meshes, files, centre, size) {
  const [draws, spares] = sparesApart(given);
  const dark = spares && effectEntry(spares, meshes, files, centre, size);
  const list = signalList();
  const complete = (layer) =>
    meshes.has(layer.mesh) && layerMaps(layer).every((map) => files.has(map));
  const kept = draws.layers.filter(complete);
  const warped = draws.distortion ?? [];
  const bent = warped.filter(complete);
  const { used, taken, spans } = meshesTaken(kept, meshes);
  return {
    lost:
      draws.layers.length - kept.length + warped.length - bent.length + (dark?.lost ?? 0),
    entry: {
      ...(bent.length > 0
        ? { distortion: distortionEntry(bent, meshes, files, centre, size) }
        : {}),
      meshes: taken.map(({ vertices, indices }) => ({
        vertices: placedVertices(vertices, size),
        indices,
      })),
      ...layersByBlend(kept, (layer) => ({
          mesh: used.indexOf(layer.mesh),
          ...spans.get(layer),
          facing: Number(layer.facing),
          ...(layer.solid ? { solid: 1 } : {}),
          ...(layer.inside ? { inside: 1 } : {}),
          ...(layer.lifted ? { lifted: 1 } : {}),
          ...(layer.alpha === undefined ? {} : { alpha: round4(layer.alpha) }),
          twoSided: layer.twoSided ? 1 : 0,
          clamp: layer.clamp ? 1 : 0,
          maps: layer.maps.map((map) => files.get(map)),
          frame: writtenFrame(layer.frame, centre, size),
          color: layer.color.map(round4),
          fresnel: layer.fresnel.map(round4),
          transforms: layer.transforms.flat().map(layer.volume ? round5 : round4),
          scrolls: layer.scrolls.flat().map(round4),
          ...(layer.drift ? { drift: layer.drift.flat().map(round4) } : {}),
          ...(layer.part ? { part: layer.part } : {}),
          ...(layer.soft
            ? { soft: layer.soft.map((value) => Number((value / size).toPrecision(5))) }
            : {}),
          ...(layer.pulse ? { pulse: layer.pulse } : {}),
          ...(layer.moves ? { moves: layer.moves } : {}),
          ...(layer.far ? { far: layer.far } : {}),
          ...(layer.long ? { long: layer.long } : {}),
          ...(layer.place ? { place: layer.place } : {}),
          ...(layer.live ? { live: layerLive(layer, list, centre, size) } : {}),
          ...(layer.later ? { perVertex: layer.perVertex ?? layer.twoSided ? 1 : 0 } : {}),
          ...(layer.second ? { second: writtenHalf(layer.second, files) } : {}),
          ...(layer.glass ? { glass: writtenGlass(layer.glass, files) } : {}),
          ...(layer.motion ? { motion: writtenMotion(layer.motion, files) } : {}),
          ...(layer.twoColor ? { twoColor: layer.twoColor.map(round5) } : {}),
          ...(layer.axis ? { axis: layer.axis.map(round4) } : {}),
          ...(layer.cube ? { cube: writtenCube(layer.cube, files) } : {}),
          ...(layer.volume ? { volume: writtenVolume(layer.volume, files, size) } : {}),
          ...(layer.haze ? { haze: [...layer.haze.map(round5), round5(size)] } : {}),
      })),
      ...writtenTraffic(draws, files, centre, size),
      ...writtenLines(draws, files, centre, size),
      ...flaresByProfile(draws.flares, draws.halos ?? [], draws.turned ?? [], centre, size),
      ...writtenLive(draws, list, centre, size),
      ...(dark ? { spares: dark.entry } : {}),
    },
  };
}

export function entryVertices({
  meshes,
  layers,
  alphaLayers = [],
  moreLayers = [],
  shadedLayers = [],
  insideLayers = [],
  cubeLayers = [],
  volumeLayers = [],
}) {
  const later = [
    ...alphaLayers,
    ...moreLayers,
    ...shadedLayers,
    ...insideLayers,
    ...cubeLayers,
    ...volumeLayers,
  ];
  const onlyBlended = new Set(later.map((layer) => layer.mesh));
  for (const { mesh } of layers) onlyBlended.delete(mesh);
  const counted = meshes.filter((_, mesh) => !onlyBlended.has(mesh));
  return counted.reduce((sum, mesh) => sum + mesh.vertices.length, 0) / VERTEX_NUMBERS;
}

const ENTRY_LISTS = [
  'layers',
  'alphaLayers',
  'moreLayers',
  'shadedLayers',
  'insideLayers',
  'cubeLayers',
  'volumeLayers',
  'flares',
  'halos',
  'turned',
  'traffic',
  'lines',
  'gleams',
];

const shown = (entry) =>
  ENTRY_LISTS.some((list) => entry[list]?.length > 0) ||
  entry.distortion !== undefined ||
  entry.spares !== undefined;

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
