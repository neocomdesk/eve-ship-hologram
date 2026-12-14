import { createHash } from 'node:crypto';
import { BlackReader } from './hologramBlack.mjs';
import { round4 } from './hologramSkins.mjs';

const LOCATOR = /^(locator_[a-z]+_)(\d+)([a-z]?)$/;
const MODULE_CATEGORY = 7;
export const TURRET_CLIPS = [
  { key: 'rest>warp', names: ['Pack'] },
  { key: 'warp', names: ['Inactive'] },
  { key: 'warp>rest', names: ['Deploy'] },
];
const TURRET_FILE = /^res:\/dx9\/model\/turret\/.+\.red$/i;

export function turretMounts(locators, partOf = () => 0) {
  const found = (locators ?? [])
    .filter((locator) => locator?.transform?.length === 16 && typeof locator.name === 'string')
    .flatMap((locator) => {
      const match = locator.name.toLowerCase().match(LOCATOR);
      if (!match) return [];
      const [, prefix, group, letter] = match;
      return [{ prefix, group: Number(group), letter, locator }];
    })
    .sort(
      (a, b) =>
        a.prefix.localeCompare(b.prefix) || a.group - b.group || a.letter.localeCompare(b.letter)
    );
  if (found.length === 0) return null;
  const mounts = {};
  for (const { prefix, group, locator } of found)
    (mounts[prefix] ??= []).push([
      group,
      partOf(locator.name),
      ...locator.transform.map(round4),
    ]);
  return mounts;
}

export function locatorPart(bones, numbers, name) {
  const lower = name.toLowerCase();
  let index = bones.findIndex((bone) => bone.name?.toLowerCase() === lower);
  for (let steps = 0; index >= 0 && index < bones.length && steps <= bones.length; steps++) {
    if ((numbers[index] ?? 0) > 0) return numbers[index];
    index = bones[index].parent;
  }
  return 0;
}

const SET_MEMBERS = {
  name: 'string',
  state: 'uint',
  maxTrackingTime: 'float',
  boundingSphere: 4,
  bottomClipHeight: 'float',
  locatorName: 'string',
  turretEffect: 'object',
  geometryResPath: 'string',
  effectFilePath: 'string',
  options: 'options',
  constParameters: 'constants',
  parameters: 'list',
  resources: 'list',
  resourcePath: 'string',
  value: 4,
};
const SET_CLASSES = ['EveTurretSet', 'Tr2Effect', 'TriTextureParameter', 'Tr2Vector4Parameter'];
const SKIPPED_ROWS = { options: { size: 16, read: () => null }, constants: { size: 24, read: () => null } };

export function parseTurretSet(bytes) {
  const set = new BlackReader(bytes, {
    membersOf: (name) => (SET_CLASSES.includes(name) ? SET_MEMBERS : undefined),
    structs: SKIPPED_ROWS,
  }).object();
  const effect = set?.turretEffect;
  if (!set?.geometryResPath || !set.locatorName || !effect || effect.unreadable) return null;
  return {
    locator: set.locatorName.toLowerCase(),
    clip: set.bottomClipHeight === undefined ? null : round4(set.bottomClipHeight),
    boundingSphere: set.boundingSphere ?? null,
    geometry: set.geometryResPath,
    textures: (effect.resources ?? [])
      .filter((resource) => resource?.name && resource.resourcePath)
      .map(({ name, resourcePath }) => ({ name, resFilePath: resourcePath })),
  };
}

export function turretGraphics({ types, groups, graphics }) {
  const files = new Map();
  for (const [id, { groupID, graphicID, published }] of types) {
    const file = graphics.get(graphicID ?? 0)?.graphicFile;
    if (!published || groups.get(groupID)?.categoryID !== MODULE_CATEGORY) continue;
    if (typeof file === 'string' && TURRET_FILE.test(file)) files.set(id, file.toLowerCase());
  }
  return files;
}

export function turretModelName(path) {
  const stem = path
    .split('/')
    .at(-1)
    .replace(/\.red$/i, '');
  return `${stem}-${createHash('md5').update(path.toLowerCase()).digest('hex').slice(0, 6)}`;
}

export function turretIndex(typeFiles, built) {
  const names = [...new Set(typeFiles.values())].filter((file) => built.has(file)).sort();
  const numberOf = new Map(names.map((file, i) => [file, i]));
  const types = {};
  for (const [typeId, file] of [...typeFiles].sort(([a], [b]) => a - b))
    if (numberOf.has(file)) types[typeId] = numberOf.get(file);
  return { types, models: names.map((file) => built.get(file)) };
}
