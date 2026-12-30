import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { CACHE_ROOT } from './lib/cacheRoot.mjs';
import { readCcpStaticDataFiles } from './lib/ccpStaticData.mjs';
import { fetchBytes, fetchResfileIndex } from './lib/resfiles.mjs';
import { writeAtomic } from './lib/writeAtomic.mjs';

const USER_AGENT = 'eve-ship-hologram (github.com/neocomdesk/eve-ship-hologram)';
const SDE_CACHE_DIR = resolve(process.env.SDE_CACHE_DIR || join(CACHE_ROOT, 'sde'));

const RESOURCES_ORIGIN = 'https://resources.eveonline.com';
const HULL_CATEGORIES = [6, 22, 65];
const CONTAINER_GROUPS = [12, 340, 448, 649];

export async function openClient(cacheDir, client) {
  const { build, index } = client ?? (await fetchResfileIndex(USER_AGENT));
  const open = async (resource) => {
    const entry = index.get(resource.toLowerCase());
    if (entry === undefined) throw new Error(`${resource}: not in the resource index`);
    const file = join(cacheDir, 'res', entry.cdnPath);
    if (!file.startsWith(join(cacheDir, 'res') + sep))
      throw new Error(`${resource}: its CDN path leaves the cache`);
    const cached = await readFile(file).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (cached) return cached;
    const bytes = await fetchBytes(`${RESOURCES_ORIGIN}/${entry.cdnPath}`, USER_AGENT);
    if (createHash('md5').update(bytes).digest('hex') !== entry.md5)
      throw new Error(`${resource}: checksum mismatch`);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, bytes);
    return bytes;
  };
  return { build, index, open, exists: (resource) => index.has(resource.toLowerCase()) };
}

const rows = (text) =>
  new Map(
    text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
      .map((row) => [row._key, row])
  );

export async function readHullTables() {
  const files = await readCcpStaticDataFiles(
    SDE_CACHE_DIR,
    [
      'types.jsonl',
      'typeDogma.jsonl',
      'groups.jsonl',
      'graphics.jsonl',
      'skins.jsonl',
      'skinMaterials.jsonl',
      'graphicMaterialSets.jsonl',
      'skinrComponents.jsonl',
      'skinrSlotsToMaterials.jsonl',
      'skinrSlotConfigurations.jsonl',
    ],
    USER_AGENT
  );
  return {
    types: rows(files['types.jsonl']),
    dogma: rows(files['typeDogma.jsonl']),
    groups: rows(files['groups.jsonl']),
    graphics: rows(files['graphics.jsonl']),
    skins: rows(files['skins.jsonl']),
    skinMaterials: rows(files['skinMaterials.jsonl']),
    materialSets: rows(files['graphicMaterialSets.jsonl']),
    designComponents: rows(files['skinrComponents.jsonl']),
    designSlots: rows(files['skinrSlotsToMaterials.jsonl']),
    designLimits: rows(files['skinrSlotConfigurations.jsonl']),
  };
}

export function hullTypes({ types, groups, graphics }) {
  const hulls = new Map();
  for (const [id, { groupID, graphicID, published }] of types) {
    const hull = graphics.get(graphicID ?? 0)?.sofHullName;
    const category = groups.get(groupID)?.categoryID;
    const isHull = CONTAINER_GROUPS.includes(groupID) || HULL_CATEGORIES.includes(category);
    if (published && isHull && hull !== undefined) hulls.set(id, hull);
  }
  return hulls;
}

const WARP_SPEED = 600;
const MAX_VELOCITY = 37;
const AGILITY = 70;
const FRICTION = 1e6;

export function flightOf({ types, dogma }, typeId) {
  const values = new Map(
    (dogma.get(typeId)?.dogmaAttributes ?? []).map(({ attributeID, value }) => [attributeID, value])
  );
  const inertia = ((types.get(typeId)?.mass ?? 0) * (values.get(AGILITY) ?? 0)) / FRICTION;
  const flight = [values.get(WARP_SPEED) ?? 0, values.get(MAX_VELOCITY) ?? 0, inertia];
  return flight.every((value) => value > 0)
    ? flight.map((value) => Math.round(value * 1e4) / 1e4)
    : null;
}
