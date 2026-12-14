import { BlackReader, stringTables } from './hologramBlack.mjs';

const isNone = (value) => typeof value !== 'string' || value === '' || value.toLowerCase() === 'none';
const named = (value) => (isNone(value) ? null : value);

export function materialSetLook(row) {
  const materials = [row.material1, row.material2, row.material3, row.material4].map(named);
  return {
    faction: named(row.sofFactionName),
    materials: materials.some(Boolean) ? materials : null,
    pattern: isNone(row.sofPatternName)
      ? null
      : {
          name: row.sofPatternName.toLowerCase(),
          materials: [named(row.custommaterial1), named(row.custommaterial2)],
        },
    insert: row.resPathInsert === undefined ? undefined : named(row.resPathInsert),
  };
}

export const wornInsert = (insert, factionInsert) => (insert === undefined ? factionInsert : insert);

export function skinChoices({ skins, materials, built, drawable }) {
  const picked = new Map();
  for (const skin of [...skins].sort((a, b) => a._key - b._key)) {
    const material = materials.get(skin.skinMaterialID);
    if (!skin.visibleTranquility || !material) continue;
    const set = material.materialSetID;
    const name = material.displayName?.en ?? `${set}`;
    for (const type of skin.types ?? []) {
      const key = `${type} ${set}`;
      if (!built.has(type) || picked.has(key) || !drawable(set, type)) continue;
      picked.set(key, [type, [skin._key, name, set]]);
    }
  }
  const types = {};
  for (const [type, choice] of picked.values()) (types[type] ??= []).push(choice);
  for (const list of Object.values(types))
    list.sort(([idA, a], [idB, b]) => a.localeCompare(b, 'en') || idA - idB);
  return types;
}

const PATTERN_MEMBERS = {
  sof6: 'bool',
  name: 'string',
  layer1: 'object',
  layer2: 'object',
  projections: 'list',
  applicationGroups: 'list',
  layer1Properties: 'object',
  layer2Properties: 'object',
  textureName: 'string',
  textureResFilePath: 'string',
  projectionTypeU: 'uint',
  projectionTypeV: 'uint',
  materialSource: 'uint',
  isTargetMtl1: 'bool',
  isTargetMtl2: 'bool',
  isTargetMtl3: 'bool',
  isTargetMtl4: 'bool',
  transformLayer1: 'object',
  transformLayer2: 'object',
  position: 3,
  scaling: 3,
  rotation: 4,
  isMirrored: 'bool',
  ...Object.fromEntries(
    ['Primary', 'Glass', 'Sails', 'Reactor', 'Darkhull', 'Rock', 'Monument', 'Ornament', 'SimplePrimary'].map(
      (area) => [area, 'bool']
    )
  ),
};

function readLayer(layer) {
  if (!layer?.textureResFilePath) return null;
  return {
    mask: layer.textureResFilePath,
    modes: [layer.projectionTypeU ?? 0, layer.projectionTypeV ?? 0],
    source: layer.materialSource ?? 0,
    targets: [1, 2, 3, 4].map((slot) => (layer[`isTargetMtl${slot}`] === false ? 0 : 1)),
  };
}

export function parsePattern(bytes) {
  const pattern = new BlackReader(bytes, {
    membersOf: () => PATTERN_MEMBERS,
    strict: true,
  }).object();
  if (pattern.sof6) return null;
  const hulls = {};
  for (const { name, transformLayer1, transformLayer2 } of pattern.projections ?? [])
    if (name) hulls[name.toLowerCase()] = [transformLayer1 ?? null, transformLayer2 ?? null];
  return { layers: [readLayer(pattern.layer1), readLayer(pattern.layer2)], hulls };
}

function rotationRows([x, y, z, w]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

export function patternRows(transform) {
  const { position = [0, 0, 0], scaling, rotation = [0, 0, 0, 1], isMirrored } = transform ?? {};
  if (!scaling || scaling[1] === 0 || scaling[2] === 0) return null;
  const turned = rotationRows(rotation);
  const row = (k) => {
    const axis = [0, 1, 2].map((i) => turned[i][k] / (2 * scaling[k]));
    return [...axis, 0.5 - axis.reduce((sum, value, i) => sum + value * position[i], 0)].map(
      (value) => Math.round(value * 1e7) / 1e7 || 0
    );
  };
  return [...row(1), ...row(2), isMirrored ? 1 : 0];
}

const PATTERN_SOURCE = 4;

export function patternLayers(pattern, materials) {
  const layers = pattern.layers.map((layer) => {
    if (!layer?.targets.some(Boolean)) return null;
    const own = layer.source >= PATTERN_SOURCE;
    const material = own ? materials[layer.source - PATTERN_SOURCE] : null;
    return own && !material
      ? { ...layer, material: null, unnamed: true }
      : { ...layer, material: material ?? null };
  });
  return layers.some(Boolean) ? layers : null;
}

export function patternPlaces(pattern, layers, hull) {
  const placed = pattern.hulls[hull.toLowerCase()];
  const rows = layers.map((layer, i) => (layer && placed ? patternRows(placed[i]) : null));
  return rows.some(Boolean) ? rows : null;
}

export function recordName(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  if (strings[bytes.readUInt16LE(dataStart + 10)] !== 'name') return null;
  return strings[bytes.readUInt16LE(dataStart + 12)]?.toLowerCase() || null;
}

export function factionPatternMaterial(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const id = strings.indexOf('defaultPatternLayer1MaterialName');
  if (id < 0) return null;
  for (let at = dataStart; at + 4 <= bytes.length; at++)
    if (bytes.readUInt16LE(at) === id) return strings[bytes.readUInt16LE(at + 2)] || null;
  return null;
}

export function wornLooks(lookKeys, lookOf) {
  const looks = new Map();
  for (const [set, keys] of lookKeys) {
    const worn = {};
    for (const [own, key] of Object.entries(keys)) {
      const [plain, skin] = [lookOf(own), lookOf(key)];
      worn[own] = Object.fromEntries(
        Object.keys(skin)
          .filter((field) => JSON.stringify(plain[field]) !== JSON.stringify(skin[field]))
          .map((field) => [field, skin[field] ?? null])
      );
    }
    looks.set(set, worn);
  }
  return looks;
}

export function blockedByType(areas) {
  const seen = new Map();
  for (const area of areas) {
    const type = area.areaType ?? 0;
    seen.set(type, (seen.get(type) ?? new Set()).add(area.blockedMaterials ?? 0));
  }
  const masks = {};
  const mixed = [];
  for (const [type, values] of seen) {
    if (values.size > 1) mixed.push(type);
    else if ([...values][0] !== 0) masks[type] = [...values][0];
  }
  return { masks, mixed };
}
