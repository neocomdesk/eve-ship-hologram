import { createHash } from 'node:crypto';
import { stringTables } from './hologramBlack.mjs';
import { HULL_STRIDE } from './hologramVectors.mjs';
import { MAX_ENGINES } from '../../src/engines.ts';

const COLOR_SET_CLASS = 'EveSOFDataFactionColorSet';
const COLOR_BYTES = 18;
const SPOTLIGHT_COLORS = ['PrimarySpotlight', 'SecondarySpotlight', 'TertiarySpotlight'];
const FIRST_SPOTLIGHT_TYPE = 36;
export const round4 = (value) => Math.round(value * 10000) / 10000 || 0;

const BLACK = [0, 0, 0];
const UNSET = {
  PrimaryBillboard: [2.5, 2.5, 2.5],
  PrimaryWarpFx: [1, 0.388, 0.2],
  PrimaryAttackFx: [1, 0.094, 0.043],
  PrimarySiegeFx: [1, 0.369, 0.176],
  PrimaryDockedFx: [0.298, 0.51, 0.886],
};

export const factionColorSet = (stored) => ({
  ...Object.fromEntries(COLOR_TYPE_NAMES.map((name) => [name, UNSET[name] ?? BLACK])),
  ...Object.fromEntries(
    Object.entries(stored).map(([name, color]) => [name.replace(/FX$/, 'Fx'), color])
  ),
});

export function parseFactionColors(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(COLOR_SET_CLASS);
  if (classId < 0) return null;
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isColorSet =
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length &&
      (size - 2) % COLOR_BYTES === 0;
    if (!isColorSet) continue;
    const colors = {};
    for (let member = at + 10; member < at + 8 + size; member += COLOR_BYTES) {
      colors[strings[bytes.readUInt16LE(member)]] = [0, 1, 2].map(
        (channel) => Math.round(bytes.readFloatLE(member + 2 + channel * 4) * 1000) / 1000
      );
    }
    return factionColorSet(colors);
  }
  return null;
}

const USAGE = /^materialUsageMtl([1-4])$/;
const AFTER_USAGE = /^(materialUsageMtl[1-4]|defaultPattern\w*)$/;
const USAGE_BYTES = 6;

export function parseMaterialUsage(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const usage = [0, 1, 2, 3];
  const end = dataStart + 8 + bytes.readUInt32LE(dataStart + 4);
  for (let at = dataStart + 10; at + USAGE_BYTES <= end; at++) {
    const slot = USAGE.exec(strings[bytes.readUInt16LE(at)] ?? '');
    if (!slot) continue;
    const value = bytes.readUInt32LE(at + 2);
    const next = at + USAGE_BYTES;
    const member =
      next === end ||
      (next + 2 <= end && AFTER_USAGE.test(strings[bytes.readUInt16LE(next)] ?? ''));
    if (value <= 3 && member) usage[slot[1] - 1] = value;
  }
  return usage.every((value, i) => value === i) ? null : usage;
}

export const spotlightColors = (colors) => SPOTLIGHT_COLORS.map((name) => colors[name]);

export function skinSetName(albedoPath) {
  const base = albedoPath
    .split('/')
    .at(-1)
    .replace(/_a\.dds$/i, '');
  return `${base}-${createHash('md5').update(albedoPath.toLowerCase()).digest('hex').slice(0, 6)}`;
}

const stem = (path) =>
  path
    .split('/')
    .at(-1)
    .replace(/(_[am])?\.dds$/i, '')
    .toLowerCase();

export function partKey({ normalMap, materialMap }) {
  return (materialMap ? `${normalMap}\n${materialMap}` : normalMap).toLowerCase();
}

export function textureSetOf(textures) {
  const paths = Object.fromEntries(
    (textures ?? []).map(({ name, resFilePath }) => [name, resFilePath])
  );
  if (!paths.AlbedoMap) return null;
  const { MaterialMap: material } = paths;
  const own = material && stem(material) !== stem(paths.AlbedoMap);
  return {
    name: own ? `${skinSetName(paths.AlbedoMap)}-${stem(material)}` : skinSetName(paths.AlbedoMap),
    albedo: paths.AlbedoMap,
    material: paths.MaterialMap ?? null,
    roughness: paths.RoughnessMap ?? null,
    glow: paths.GlowMap ?? null,
    paint: paths.PaintMaskMap ?? null,
    dirt: paths.DirtMap ?? null,
    normal: paths.NormalMap ?? null,
  };
}

const FACTION_STRINGS = ['name', 'description', 'resPathInsert'];

export function parseResPathInsert(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  for (let member = dataStart + 10; member + 4 <= bytes.length; member += 4) {
    const name = strings[bytes.readUInt16LE(member)];
    if (!FACTION_STRINGS.includes(name)) return null;
    if (name === 'resPathInsert') return strings[bytes.readUInt16LE(member + 2)] || null;
  }
  return null;
}

export function insertedPath(path, insert) {
  const folder = path.lastIndexOf('/');
  const stub = path.lastIndexOf('_');
  if (folder < 0 || stub < folder) return null;
  return `${path.slice(0, folder + 1)}${insert}/${path.slice(folder + 1, stub)}_${insert}${path.slice(stub)}`;
}

export const SET_MAPS = ['albedo', 'material', 'roughness', 'glow', 'paint', 'dirt', 'normal'];

export function factionSet(set, insert, exists) {
  if (!insert) return set;
  const swapped = { ...set };
  for (const map of SET_MAPS) {
    const path = set[map] && insertedPath(set[map], insert);
    if (path && exists(path)) swapped[map] = path;
  }
  if (SET_MAPS.every((map) => swapped[map] === set[map])) return set;
  return { ...swapped, name: `${set.name}-${insert.toLowerCase()}` };
}

export function partSets(partKeys, areas) {
  const byPart = new Map();
  for (const area of areas) {
    const set = textureSetOf(area.textures);
    if (!set) continue;
    const key = partKey(area);
    byPart.set(key, [...(byPart.get(key) ?? []), set]);
  }
  const sets = partKeys.map((key) => byPart.get(key)?.[0] ?? null);
  const ambiguous = partKeys.some(
    (key) => new Set((byPart.get(key) ?? []).map((set) => set.name)).size > 1
  );
  return { sets, ambiguous };
}

const AREA_MATERIAL_CLASS = 'EveSOFDataAreaMaterial';
export const COLOR_TYPE_NAMES = [
  'Primary',
  'Secondary',
  'Tertiary',
  'Black',
  'White',
  'Yellow',
  'Orange',
  'Red',
  'Blue',
  'Green',
  'Cyan',
  'Fire',
  'Hull',
  'Glass',
  'Reactor',
  'Darkhull',
  'Booster',
  'Killmark',
  'PrimaryLight',
  'SecondaryLight',
  'TertiaryLight',
  'WhiteLight',
  'PrimaryHologram',
  'SecondaryHologram',
  'TertiaryHologram',
  'State0',
  'State1',
  'State2',
  'State3',
  'StateVulnerable',
  'StateInvulnerable',
  'PrimaryForcefield',
  'SecondaryForcefield',
  'PrimaryBanner',
  'PrimaryFx',
  'SecondaryFx',
  'PrimarySpotlight',
  'SecondarySpotlight',
  'TertiarySpotlight',
  'PrimaryBillboard',
  'PrimaryWarpFx',
  'PrimaryAttackFx',
  'PrimarySiegeFx',
  'PrimaryDockedFx',
];
const GLOW_COLOR_TYPES = COLOR_TYPE_NAMES.slice(0, COLOR_TYPE_NAMES.indexOf('Killmark') + 1);

const HULL_COLOR_TYPE = COLOR_TYPE_NAMES.indexOf('Hull');

const AREA_TYPE_NAMES = [
  'Primary',
  'Glass',
  'Sails',
  'Reactor',
  'Darkhull',
  'Wreck',
  'Rock',
  'Monument',
  'Ornament',
  'SimplePrimary',
  'Turret',
];

const SIMPLE_PRIMARY = AREA_TYPE_NAMES.indexOf('SimplePrimary');

export function parseFactionAreas(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(AREA_MATERIAL_CLASS);
  const areas = {};
  let simple = null;
  if (classId < 0) return areas;
  for (let at = dataStart + 2; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const type = AREA_TYPE_NAMES.indexOf(strings[bytes.readUInt16LE(at - 2)]);
    const isArea =
      type >= 0 &&
      !(type in areas) &&
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length;
    if (!isArea) continue;
    const slots = {};
    let colorType = HULL_COLOR_TYPE;
    for (let member = at + 10; member + 4 <= at + 8 + size;) {
      const name = strings[bytes.readUInt16LE(member)] ?? '';
      const slot = /^material([1-4])$/.exec(name);
      if (slot) {
        slots[slot[1]] = strings[bytes.readUInt16LE(member + 2)];
        member += 4;
      } else if (name === 'colorType' && member + 6 <= at + 8 + size) {
        colorType = bytes.readUInt32LE(member + 2);
        member += 6;
      } else break;
    }
    const named = ['1', '2', '3', '4'].map((slot) => slots[slot]);
    const first = named.find(Boolean);
    const materials = named.map((material) => material ?? (type > 0 ? first : undefined));
    if (!materials.every(Boolean)) continue;
    areas[type] = {
      materials,
      glow: GLOW_COLOR_TYPES[colorType] ?? COLOR_TYPE_NAMES[HULL_COLOR_TYPE],
    };
    if (type === SIMPLE_PRIMARY) simple = named;
  }
  if (simple && areas[0])
    areas[SIMPLE_PRIMARY].materials = simple.map(
      (material, slot) => material ?? areas[0].materials[slot]
    );
  return areas;
}

const AREA_REACH = 2;
const AREA_CELL = 4;

function centroid(corners) {
  return [0, 1, 2].map((axis) => (corners[0][axis] + corners[1][axis] + corners[2][axis]) / 3);
}

export function triangleAreas(marked, triangles, step) {
  const cell = step * AREA_CELL;
  const cellOf = (point) => point.map((value) => Math.floor(value / cell));
  const grid = new Map();
  for (const { corners, type } of marked) {
    const point = centroid(corners);
    const key = cellOf(point).join(',');
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ point, type });
  }
  return triangles.map((corners) => {
    const point = centroid(corners);
    const [x, y, z] = cellOf(point);
    let nearest = (AREA_REACH * step) ** 2;
    let found = 0;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const other of grid.get(`${x + dx},${y + dy},${z + dz}`) ?? []) {
            const distance = other.point.reduce(
              (sum, value, axis) => sum + (value - point[axis]) ** 2,
              0
            );
            if (distance < nearest) {
              nearest = distance;
              found = other.type;
            }
          }
    return found;
  });
}

export { HULL_STRIDE };

export function hullTriangles({ indices, vertexData }) {
  const corner = (i) => {
    const at = indices[i] * HULL_STRIDE;
    return [vertexData[at], vertexData[at + 1], vertexData[at + 2]];
  };
  return Array.from({ length: indices.length / 3 }, (_, i) => [
    corner(i * 3),
    corner(i * 3 + 1),
    corner(i * 3 + 2),
  ]);
}

export function areaTypesOf(runs) {
  return [...new Set(runs.flatMap((run) => run.filter((_, i) => i % 2 === 0)))].filter(
    (type) => type > 0
  );
}

export function runLengths(values) {
  const runs = [];
  for (const value of values) {
    if (runs.at(-2) === value) runs[runs.length - 1] += 1;
    else runs.push(value, 1);
  }
  return runs;
}

export function areaRuns(types, parts) {
  let at = 0;
  return parts.map((count) => {
    const runs = runLengths(types.slice(at, at + count));
    at += count;
    return runs;
  });
}

const PARAMETER_CLASS = 'EveSOFDataParameter';
const PARAMETER_BYTES = 24;
const UNSET_PARAMETER_BYTES = 6;
const BRIGHTEST = 100;

export const UNKNOWN_SURFACE = {
  diffuse: [0.05, 0.05, 0.05],
  fresnel: [0.04, 0.04, 0.04],
  dust: [0.028, 0.024, 0.019],
  gloss: 0.5,
};

export function parseMaterial(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(PARAMETER_CLASS);
  if (classId < 0) return null;
  const values = {};
  for (let at = dataStart; at + 8 + UNSET_PARAMETER_BYTES <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isParameter =
      bytes.readUInt32LE(at) !== 0 &&
      (size === PARAMETER_BYTES || size === UNSET_PARAMETER_BYTES) &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length;
    if (!isParameter) continue;
    values[strings[bytes.readUInt16LE(at + 12)]] = [0, 1, 2].map((i) =>
      size === PARAMETER_BYTES ? round4(bytes.readFloatLE(at + 16 + i * 4)) : 0
    );
    at += 7 + size;
  }
  const { DiffuseColor, FresnelColor, DustDiffuseColor, Gloss } = values;
  if (!DiffuseColor || !FresnelColor || !Gloss) return null;
  const sane = [DiffuseColor, FresnelColor, Gloss].flat().every((v) => v >= 0 && v <= BRIGHTEST);
  if (!sane) return null;
  return {
    diffuse: DiffuseColor,
    fresnel: FresnelColor,
    dust: DustDiffuseColor ?? UNKNOWN_SURFACE.dust,
    gloss: Gloss[0],
  };
}

export function findEngines(vertices, triangles) {
  const parent = vertices.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const used = new Set();
  for (const [a, b, c] of triangles) {
    used.add(a).add(b).add(c);
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
  }
  const groups = new Map();
  for (const i of used) {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), vertices[i]]);
  }
  const pieces = [...groups.values()].map((points) => {
    const low = [0, 1, 2].map((axis) => Math.min(...points.map((p) => p[axis])));
    const high = [0, 1, 2].map((axis) => Math.max(...points.map((p) => p[axis])));
    return {
      x: (low[0] + high[0]) / 2,
      y: (low[1] + high[1]) / 2,
      z: low[2],
      radius: Math.max(high[0] - low[0], high[1] - low[1]) / 2,
    };
  });
  pieces.sort((a, b) => b.radius - a.radius);
  const engines = [];
  for (const piece of pieces) {
    const home = engines.find(
      (engine) => Math.hypot(engine.x - piece.x, engine.y - piece.y) <= engine.radius * 0.9
    );
    if (home) home.z = Math.min(home.z, piece.z);
    else engines.push({ ...piece });
  }
  return engines
    .filter((engine) => engine.radius > 0)
    .slice(0, MAX_ENGINES)
    .map(({ x, y, z, radius }) => ({ position: [x, y, z], radius }));
}

export function boosterEngines(items, centre, size) {
  const round = (value) => Math.round(value * 10000) / 10000;
  const nozzles = [];
  const placed = (items ?? [])
    .filter((item) => item?.transform?.length === 16)
    .map(({ transform: t }) => ({
      x: t[12],
      y: t[13],
      z: t[14],
      radius: Math.max(Math.hypot(t[0], t[1], t[2]), Math.hypot(t[4], t[5], t[6])) / 2,
    }))
    .sort((a, b) => b.radius - a.radius);
  for (const booster of placed) {
    const home = nozzles.find(
      (nozzle) => Math.hypot(nozzle.x - booster.x, nozzle.y - booster.y) <= nozzle.radius * 0.9
    );
    if (home) home.z = Math.min(home.z, booster.z);
    else nozzles.push({ ...booster });
  }
  const left = nozzles
    .map(({ x, y, z, radius }) => [
      round((x - centre[0]) / size),
      round((y - centre[1]) / size),
      round((z - centre[2]) / size),
      round(radius / size),
    ])
    .sort((a, b) => b[3] - a[3] || Math.abs(b[0]) - Math.abs(a[0]) || b[0] - a[0]);
  const mirrors = ([x, y, z, r], [ox, oy, oz]) =>
    Math.abs(x) > r && Math.abs(x + ox) <= r && Math.abs(y - oy) <= r && Math.abs(z - oz) <= r;
  const picked = [];
  while (left.length > 0 && picked.length < MAX_ENGINES) {
    const nozzle = left.shift();
    const mirror = left.findIndex((other) => mirrors(nozzle, other));
    const group = mirror < 0 ? [nozzle] : [nozzle, ...left.splice(mirror, 1)];
    if (picked.length + group.length <= MAX_ENGINES) picked.push(...group);
  }
  return picked;
}

export const MAX_LIGHTS = 8192;
const BLINK_RATE = 0.1;
const MIN_SCALE = 1;
const MAX_SCALE = 10;
const SIZE_RUN = 4;
const round7 = (value) => Math.round(value * 1e7) / 1e7;

const MAX_CONES = 8;
export const OWN_GROUPS = ['primary'];
export const shownIn = (groups) => (set) => groups.includes(set?.visibilityGroup ?? 'primary');
export const inPrimaryGroup = shownIn(OWN_GROUPS);

const primaryCones = (sets) => sets.find(inPrimaryGroup);

const shownCones = (sets) =>
  (primaryCones(sets)?.items ?? [])
    .filter((item) => item.transform?.length === 16)
    .slice(0, MAX_CONES);

export function coneBones(sets) {
  if (primaryCones(sets)?.skinned !== true) return [];
  return shownCones(sets).map((item) => item.boneIndex ?? 0);
}

export function pickCones(sets, centre, size) {
  return shownCones(sets).map(({ transform: m, coneIntensity, colorType }) => [
    round4((m[12] - centre[0]) / size),
    round4((m[13] - centre[1]) / size),
    round4((m[14] - centre[2]) / size),
    round4(m[10] / size),
    round4(m[0] / size),
    coneIntensity?.[0] ?? 0.2,
    Math.min(Math.max((colorType ?? FIRST_SPOTLIGHT_TYPE) - FIRST_SPOTLIGHT_TYPE, 0), 2),
  ]);
}

const one = (value, fallback) => value?.[0] ?? fallback;
const largest = (item) => one(item.maxScale, MAX_SCALE);

function shownLights(sets, groups = OWN_GROUPS) {
  const items = sets.filter(shownIn(groups)).flatMap((set, index) =>
    (set.items ?? []).map((item) => ({
      ...item,
      rank: Math.min(index, 1),
      bone: set.skinned === true ? (item.boneIndex ?? 0) : null,
    }))
  );
  return items
    .filter((item) => item.position)
    .sort((a, b) => a.rank - b.rank || largest(b) - largest(a))
    .slice(0, MAX_LIGHTS);
}

export function lightBones(sets, groups) {
  return shownLights(sets, groups).map((item) => item.bone);
}

export function lightTones(sets, sof6, groups) {
  const tones = shownLights(sets, groups).map((item) => [
    round4(item.intensity?.[0] ?? 1),
    sof6 ? round4(item.saturation?.[0] ?? 1) : 1,
  ]);
  return tones.some(([intensity, saturation]) => intensity !== 1 || saturation !== 1)
    ? tones
    : null;
}

function linePoints(item) {
  const rows = rotationRows(item.rotation ?? [0, 0, 0, 1]);
  const position = item.position ?? [0, 0, 0];
  const [sx, sy] = item.scaling ?? [1, 1, 1];
  const spacing = one(item.spacing, 1);
  const turned = (local) =>
    rows.map(
      (row, axis) => position[axis] + row[0] * local[0] + row[1] * local[1] + row[2] * local[2]
    );
  if (item.isCircle === true)
    return Array.from({ length: Math.max(0, Math.trunc(spacing)) }, (_, i) => {
      const angle = (i * Math.PI * 2) / spacing;
      return turned([sx * Math.sin(angle), 0, sy * Math.cos(angle)]);
    });
  return Array.from({ length: Math.max(0, Math.trunc(sx)) }, (_, i) => turned([spacing * i, 0, 0]));
}

export function spriteLineSprites(sets) {
  return sets.map((set) => ({
    visibilityGroup: set.visibilityGroup,
    skinned: set.skinned === true,
    items: (set.items ?? []).flatMap((item) =>
      linePoints(item).map((position, i) => ({
        position,
        blinkRate: [one(item.blinkRate, BLINK_RATE)],
        blinkPhase: [one(item.blinkPhase, 0) + one(item.blinkPhaseShift, 0) * i],
        minScale: [one(item.minScale, MIN_SCALE)],
        maxScale: [one(item.maxScale, MAX_SCALE)],
        colorType: item.colorType ?? 0,
        boneIndex: item.boneIndex ?? 0,
        intensity: [one(item.intensity, 1)],
        saturation: [one(item.saturation, 1)],
        falloff: [one(item.falloff, 0)],
      }))
    ),
  }));
}

export const lightColorsOf = (colors) => COLOR_TYPE_NAMES.map((name) => colors[name]);

export function pickLights(sets, centre, size, seenFrom = 1, groups) {
  return shownLights(sets, groups).map((item) => [
    ...item.position.map((value, axis) => round4((value - centre[axis]) / size)),
    round4((largest(item) * seenFrom ** one(item.falloff, 0)) / size),
    item.colorType ?? 0,
    round4(one(item.blinkRate, BLINK_RATE)),
    round4(one(item.blinkPhase, 0)),
  ]);
}

export function lightSizes(sets, size, groups) {
  const runs = [];
  for (const item of shownLights(sets, groups)) {
    const row = [
      round7(one(item.minScale, MIN_SCALE) / size),
      round7(largest(item) / size),
      round4(one(item.falloff, 0)),
    ];
    const last = runs.length - SIZE_RUN;
    if (last >= 0 && row.every((value, i) => runs[last + i] === value)) runs[last + 3] += 1;
    else runs.push(...row, 1);
  }
  return runs;
}

export const MAX_DECALS = 48;
export const round5 = (value) => Math.round(value * 100000) / 100000 || 0;

function rotationRows([x, y, z, w]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

const LOGO_SET_CLASS = 'EveSOFDataLogoSet';
const LOGO_CLASS = 'EveSOFDataLogo';
const LOGO_NAMES = ['Primary', 'Secondary', 'Tertiary', 'Marking_01', 'Marking_02'];
const LOGO_USAGE = 6;
const HALF_EXTENT_TO_WIDTH = 2;

export function parseFactionLogos(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const setClass = strings.indexOf(LOGO_SET_CLASS);
  const logoClass = strings.indexOf(LOGO_CLASS);
  if (setClass < 0 || logoClass < 0) return {};
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isSet =
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === setClass &&
      at + 8 + size <= bytes.length;
    if (!isSet) continue;
    const end = at + 8 + size;
    const logos = {};
    for (let member = at + 10; member + 10 <= end; member++) {
      const length = bytes.readUInt32LE(member + 4);
      const isLogo =
        bytes.readUInt32LE(member) !== 0 &&
        bytes.readUInt16LE(member + 8) === logoClass &&
        member + 8 + length <= end;
      if (!isLogo) continue;
      const paths = [];
      for (let word = member + 10; word + 2 <= member + 8 + length; word++) {
        const path = strings[bytes.readUInt16LE(word)];
        if (path?.startsWith('res:') && !paths.includes(path)) paths.push(path);
      }
      const albedo = paths.find((path) => path.endsWith('_a.dds'));
      const mask = paths.find((path) => path.endsWith('_t.dds'));
      const fresnel = paths.find((path) => path.endsWith('_f.dds'));
      const normal = paths.find((path) => path.endsWith('_n.dds'));
      const roughness = paths.find((path) => path.endsWith('_r.dds'));
      const name = strings[bytes.readUInt16LE(member - 2)];
      if (albedo && mask && name) logos[name] = { albedo, mask, fresnel, normal, roughness };
      member += 7 + length;
    }
    if (Object.keys(logos).length > 0) return logos;
  }
  return {};
}

export const decalTexture = (item, name) =>
  item.textures?.find((texture) => texture.name === name)?.resFilePath;

const CYLINDRICAL_USAGE = 3;
const decalRepeats = (item) =>
  item.usage === CYLINDRICAL_USAGE
    ? (item.parameters?.find(({ name }) => name === 'DecalTextureScaling')?.value?.[3] ?? 1)
    : 0;

export const isPlacedDecal = (item) =>
  Boolean(item.position) &&
  item.rotation?.length === 4 &&
  item.scaling?.every((value) => value !== 0) === true;

export function decalBox(item, centre, size) {
  const rotation = rotationRows(item.rotation);
  const toLocal = [0, 1, 2].map((row) => [0, 1, 2].map((column) => rotation[column][row]));
  const extent = item.scaling.map((value) => value * HALF_EXTENT_TO_WIDTH);
  const rows = toLocal.flatMap((axis, k) => [
    ...axis.map((value) => round5((value * size) / extent[k])),
    round5(
      axis.reduce((sum, value, i) => sum + value * (centre[i] - item.position[i]), 0) / extent[k] +
        0.5
    ),
  ]);
  return { rows, axis: toLocal[0].map(round5) };
}

export function pickDecals(sets, centre, size, logos = {}, groups = OWN_GROUPS) {
  const primary = sets.find((set) => !set.visibilityGroup && /^primary/.test(set.name));
  const extra = sets.filter((set) => set !== primary && groups.includes(set.visibilityGroup));
  const own = groups.includes('primary') ? primary : undefined;
  const items = [own, ...extra].flatMap((set, rank) =>
    (set?.items ?? []).map((item) => ({ item, rank: Math.min(rank, 1) }))
  );
  return items
    .filter(({ item }) => isPlacedDecal(item))
    .map(({ item, rank }) => {
      const isLogo = item.usage === LOGO_USAGE;
      const logo = isLogo ? logos[LOGO_NAMES[item.logoType ?? 0]] : undefined;
      return {
        item,
        rank,
        isLogo,
        albedo: logo?.albedo ?? decalTexture(item, 'DecalAlbedoMap'),
        mask: logo?.mask ?? decalTexture(item, 'DecalTransparencyMap'),
        fresnel: logo?.fresnel ?? decalTexture(item, 'DecalFresnelMap'),
        normal: logo?.normal ?? decalTexture(item, 'DecalNormalMap'),
        roughness: logo?.roughness ?? decalTexture(item, 'DecalRoughnessMap'),
      };
    })
    .filter(({ albedo, mask }) => albedo && mask)
    .sort((a, b) => a.rank - b.rank || Number(b.isLogo) - Number(a.isLogo))
    .slice(0, MAX_DECALS)
    .map(({ item, albedo, mask, fresnel, normal, roughness }) => ({
      albedo,
      mask,
      fresnel,
      normal,
      roughness,
      repeats: decalRepeats(item),
      ...decalBox(item, centre, size),
    }));
}
