import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createEffectReader } from './effects.mjs';
import { createParticleReader } from './particles.mjs';
import { flameEntry, fogEntries, fogEntry, fogTextures } from './lib/hologramFog.mjs';
import {
  emitterEntries,
  emitterEntry,
  emitterTextures,
  GPU_NOISE,
} from './lib/hologramEmitters.mjs';
import { EVENTS, firedEntry } from './lib/hologramPropagators.mjs';
import {
  BOOSTER_SPRITE,
  FLAME_NOISE,
  GLOW_NOISE,
  boosterEntries,
  boosterLook,
  boosterTextures,
  flameNoise,
  glowNoise,
  raceBooster,
} from './lib/hologramBoosters.mjs';
import { hullEffectEntry, hullEffectTextures } from './lib/hologramHullEffects.mjs';
import { finishesEntry, finishTextures } from './lib/hologramFinishes.mjs';
import { createGr2Reader } from './gr2.mjs';
import { flightOf, hullTypes, openClient, readHullTables } from './client.mjs';
import { unpackBitKnit2 } from './vendor/bitknit2.mjs';
import { unpackOodle1 } from './vendor/oodle1.mjs';
import {
  GRID_FILE,
  GRID_SIZE,
  gridPixels,
  NEBULA_FACE_SIZE,
  NEBULA_FILE,
  NEBULA_SIZE,
  nebulaFaces,
  SKIES,
  SKY_SIZE,
  STUDIO_FACE_SIZE,
  STUDIO_FILE,
} from './vendor/backdrop.mjs';
import { CACHE_ROOT } from './lib/cacheRoot.mjs';
import { levelSeams } from './lib/cubeSeams.mjs';
import { jobCount } from './lib/jobCount.mjs';
import { mapOnWorkers } from './lib/workerPool.mjs';
import {
  factionSet,
  parseResPathInsert,
  pickDecals,
  parseFactionColors,
  parseMaterialUsage,
  parseFactionLogos,
  SET_MAPS,
  spotlightColors,
  lightColorsOf,
  parseFactionAreas,
  areaTypesOf,
  parseMaterial,
  UNKNOWN_SURFACE,
} from './lib/hologramSkins.mjs';
import {
  parseFactionPlanes,
  planeEntries,
  planeFileName,
  planeTextures,
} from './lib/hologramPlanes.mjs';
import {
  ALPHA_MAP,
  VOLUME_MAP,
  effectEntries,
  effectMeshes,
  effectTextures,
  listed,
  AT_SPEED,
  IN_SIEGE,
  IN_WARP,
  pickEffects,
  parseFactionGroups,
} from './lib/hologramEffects.mjs';
import { eightBit } from './lib/hologramFloatTexture.mjs';
import {
  moreLightLists,
  ownWaves,
  pickPointLights,
  unflownProblems,
  wavesEntry,
} from './lib/hologramPointLights.mjs';
import { derivedParts, derivedSpins } from './lib/hologramDerived.mjs';
import { gatherRiders, riderEntries } from './lib/hologramRiders.mjs';
import {
  pickSmartLights,
  smartLightEntries,
  smartLightMeshes,
} from './lib/hologramSmartLights.mjs';
import { MAX_GLOW_PAIRS, MAX_GLOWS } from './lib/hologramGlows.mjs';
import {
  parseFactionSpotlights,
  pickSpotlights,
  spotlightTextures,
} from './lib/hologramSpotlights.mjs';
import { occlusionRows } from './lib/hologramOcclusion.mjs';
import { turretGraphics, turretIndex } from './lib/hologramTurrets.mjs';
import { CLOAKS } from './lib/hologramCloaks.mjs';
import { BURSTS, moduleIndex, OVERLAYS, SHIP_BEAMS } from './lib/hologramModules.mjs';
import { launcherMissiles } from './lib/hologramMissiles.mjs';
import { firingCycles, isGun, toolKind } from './lib/hologramWeapons.mjs';
import { splitTables } from './lib/hologramBodies.mjs';
import {
  bodiesOf,
  isBody,
  shipOfBody,
  subsystemEntry,
  subsystemHulls,
} from './lib/hologramSubsystems.mjs';
import { parseHull } from './blackLights.mjs';
import { BANNER_SHADER_FILE, bannerShader, pickBanners } from './lib/hologramBanners.mjs';
import { opaqueEntries, opaqueModels } from './lib/hologramOpaques.mjs';
import { readOpaqueModels } from './opaques.mjs';
import { readTurretModels } from './turrets.mjs';
import { moduleTextures, readModuleLooks, writeModuleLooks } from './modules.mjs';
import { weaponTextures, writeWeapons } from './weapons.mjs';
import { planPaints, writePaints } from './paints.mjs';
import { planDesigns, writeDesigns } from './designs.mjs';
import { hazeEntries } from './lib/hologramHaze.mjs';
import { lookLightsEntry, lookLightsProblems, pickLookLights } from './lib/hologramLookLights.mjs';
import { lostEffects } from './lib/lostEffects.mjs';
import { missingFiles } from './lib/missingFiles.mjs';
import { recordName, wornLooks } from './lib/hologramPaints.mjs';

const USAGE = `Usage: node pipeline/build.mjs [options]

  --out <dir>        where the hulls and skins go (default: .cache/hologram-skins)
  --cache-dir <dir>  the client files, textures and shading kept between runs
                     (default: ~/.cache/eve-ship-hologram/client)
  --only <hulls>     comma-separated hull names, to try a few; a strategic cruiser
                     brings all its bodies, or only those named (csc1_t3_2213)
`;

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: '.cache/hologram-skins' },
    'cache-dir': { type: 'string', default: join(CACHE_ROOT, 'client') },
    only: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const cacheDir = resolve(values['cache-dir']);
const { build, index, open, exists } = await openClient(cacheDir);
const tables = await readHullTables();
const typeHulls = hullTypes(tables);
const readGr2 = createGr2Reader({ unpackBitKnit2, unpackOodle1 });
const effectReader = createEffectReader(open, readGr2);

const out = resolve(values.out);
await Promise.all(
  ['hulls', 'normals', 'stances', 'warps', 'siege', 'turrets', 'modules', 'backdrop', 'paints', 'bodies'].map((folder) =>
    rm(join(out, folder), { recursive: true, force: true })
  )
);

const only = values.only ? new Set(values.only.split(',')) : null;
const shipTypes = {};
const types = {};
const boosterRaces = {};
const shipRaces = {};
for (const [typeId, hullName] of typeHulls) {
  if (only && !only.has(hullName)) continue;
  shipTypes[typeId] = hullName;
  const faction = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofFactionName;
  if (faction) types[typeId] = [hullName, faction];
  const race = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofRaceName;
  if (race) shipRaces[typeId] = [hullName, race];
  if (faction && race) (boosterRaces[hullName] ??= {})[faction] ??= race;
}

const pairs = Object.values(types);
const subsystemsBuilt = [...subsystemHulls(tables)].filter(
  ([, hullName]) => !only || [...only].some((base) => hullName.startsWith(`${base}_s`))
);
const bodyNames = {};
const askedBodies = [...(only ?? [])].filter(isBody);
for (const ship of new Set(pairs.map(([hull]) => hull))) {
  const bodies = bodiesOf(
    ship,
    subsystemsBuilt.map(([, hullName]) => hullName)
  );
  const asked = askedBodies.filter((name) => shipOfBody(name) === ship);
  if (bodies.length > 0)
    bodyNames[ship] = asked.length > 0 ? bodies.filter((name) => asked.includes(name)) : bodies;
}
for (const [ship, faction] of [...pairs])
  for (const body of bodyNames[ship] ?? []) {
    pairs.push([body, faction]);
    if (boosterRaces[ship]) boosterRaces[body] = boosterRaces[ship];
  }

const hulls = {};
const shipHulls = {};
const hullParts = {};
const inserts = {};
const engines = {};
const hullBoosters = {};
const lights = {};
const hullLightTones = {};
const hullLightSizes = {};
const cones = {};
const hullSpotlights = {};
const factionSpots = {};
const hullDecals = {};
const hullAreas = {};
const hullAreaLooks = {};
const hullOcclusion = {};
const hullSpins = {};
const hullMoves = {};
const hullStances = {};
const hullWarps = {};
const hullStanceRows = {};
const hullWarpRows = {};
const hullSiege = {};
const hullSiegeRows = {};
const bannerPicks = {};
const hullTurrets = {};
const hullBlocked = {};
const hullShapes = {};
const hullVeils = {};
let loopedHulls = 0;
let otherwiseMoving = 0;
let heldBones = 0;
const factionLogos = {};
const decalPicks = {};
const planePicks = {};
const hazePicks = {};
const factionColors = {};
const factionPlanes = {};
const effectPicks = {};
const hullFxPicks = {};
const hullFinishes = {};
const smartPicks = {};
const POINT_LIGHTS_OFF = [];
const lightPicks = {};
const GLOW_DECALS_OFF = [];
const glowPicks = {};
const glowsDropped = [];
const hullBones = {};
const hullBoneParts = {};
const factionGroups = {};
const hullLookLights = {};
const sets = new Map();
const problems = [];
const records = new Map();
for (const path of index.keys()) {
  const folder = /^res:\/dx9\/model\/spaceobjectfactory\/(factions|patterns)\/[^/]+\.black$/.exec(
    path
  )?.[1];
  if (!folder) continue;
  try {
    const name = recordName(await open(path));
    if (name && !records.has(`${folder}/${name}`)) records.set(`${folder}/${name}`, path);
  } catch (error) {
    problems.push(`${path}: ${error.message}`);
  }
}
const recordFile = (folder, name) => records.get(`${folder}/${name.toLowerCase()}`);
const read = [...new Set([...Object.values(shipTypes), ...pairs.map(([hull]) => hull)])];
const found = await mapOnWorkers(
  new URL('./hull.mjs', import.meta.url),
  read,
  {
    cacheDir,
    out,
    client: { build, index },
    pointLightsOff: POINT_LIGHTS_OFF,
    glowDecalsOff: GLOW_DECALS_OFF,
  },
  jobCount()
);
const gathered = {
  shipHull: shipHulls,
  engines,
  boosters: hullBoosters,
  cones,
  spotlights: hullSpotlights,
  lights,
  lightTones: hullLightTones,
  lightSizes: hullLightSizes,
  planes: planePicks,
  haze: hazePicks,
  decals: hullDecals,
  glows: glowPicks,
  lookLights: hullLookLights,
  parts: hullParts,
  areas: hullAreas,
  looks: hullAreaLooks,
  effects: effectPicks,
  hullFx: hullFxPicks,
  finishes: hullFinishes,
  smart: smartPicks,
  pointLights: lightPicks,
  spins: hullSpins,
  moves: hullMoves,
  stanceRows: hullStanceRows,
  warpRows: hullWarpRows,
  siegeRows: hullSiegeRows,
  turrets: hullTurrets,
  banners: bannerPicks,
  boneStates: hullBones,
  boneParts: hullBoneParts,
  occlusion: hullOcclusion,
  blocked: hullBlocked,
  shape: hullShapes,
  veil: hullVeils,
};
for (const [i, hullName] of read.entries()) {
  const hull = found[i];
  for (const [key, into] of Object.entries(gathered))
    if (hull[key] !== undefined) into[hullName] = hull[key];
  if (hull.glowsDropped) glowsDropped.push(hullName);
  if (hull.looped) loopedHulls += 1;
  if (hull.otherwiseMoving) otherwiseMoving += 1;
  heldBones += hull.held ?? 0;
  problems.push(...hull.problems);
}
const derivers = {};
const spinDerivers = [];
let derivedCount = 0;
for (const [hullName, parts] of Object.entries(hullBoneParts)) {
  if (!hullMoves[hullName]) {
    if (!hullSpins[hullName]) continue;
    const spun = derivedSpins(hullSpins[hullName]);
    spinDerivers.push(spun);
    parts.derive = spun.derive;
    continue;
  }
  const deriver = derivedParts({
    moves: hullMoves[hullName],
    stances: hullStanceRows[hullName] ?? null,
    warp: hullWarpRows[hullName] ?? null,
    siege: hullSiegeRows[hullName] ?? null,
  });
  derivers[hullName] = deriver;
  parts.derive = deriver.derive;
}

const turretFiles = turretGraphics(tables);
const guns = [...turretFiles.keys()].filter((typeId) => isGun(tables, typeId));
const tools = [...turretFiles.keys()].filter((typeId) => toolKind(tables, typeId));
const {
  built: turretModels,
  weapons,
  problems: turretProblems,
} = await readTurretModels({
  files: turretFiles,
  armed: new Set([...guns, ...tools].map((typeId) => turretFiles.get(typeId))),
  missiles: launcherMissiles(tables, turretFiles),
  open,
  exists,
  readGr2,
  readMesh: effectReader.mesh,
  out,
});
problems.push(...turretProblems);
const moduleLooks = await readModuleLooks({
  open,
  races: new Set(Object.values(shipRaces).map(([, race]) => race)),
  readMesh: effectReader.mesh,
});
problems.push(...moduleLooks.problems);

const subsystems = { types: {}, hulls: {} };
for (const [typeId, hullName] of subsystemsBuilt) {
  try {
    const entry = subsystemEntry(
      parseHull(await open(`res:/dx9/model/spaceobjectfactory/hulls/${hullName}.black`))
    );
    subsystems.types[typeId] = hullName;
    const text = JSON.stringify(entry);
    const file = `${hullName}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
    await writeFile(join(out, 'turrets', `${file}.json`), text);
    subsystems.hulls[hullName] = file;
  } catch (error) {
    problems.push(`${hullName}: its subsystem mounts could not be read (${error.message})`);
  }
}

async function loadSurface(name) {
  try {
    const parsed = parseMaterial(
      await open(`res:/dx9/model/spaceobjectfactory/materials/${name}.black`)
    );
    if (parsed) return parsed;
    problems.push(`material ${name}: unexpected layout, drawn as plain grey`);
  } catch (error) {
    problems.push(`material ${name}: ${error.message}, drawn as plain grey`);
  }
  return UNKNOWN_SURFACE;
}

const surfaces = new Map();
function readSurface(name) {
  if (!surfaces.has(name)) surfaces.set(name, loadSurface(name));
  return surfaces.get(name);
}

async function factionPaint(faction, bytes, hullNames, notes = problems) {
  const colors = parseFactionColors(bytes);
  const areas = parseFactionAreas(bytes);
  const area = areas[0];
  if (!colors || !area) {
    notes.push(`faction ${faction}: no ${colors ? 'materials' : 'colours'}`);
    return null;
  }
  const turretUsage = parseMaterialUsage(bytes);
  const paint = {
    spotlight: spotlightColors(colors),
    ...(turretUsage ? { turretUsage } : {}),
    lightColors: lightColorsOf(colors),
    heat: [colors.Booster, colors.Reactor],
    glow: colors[area.glow],
    materials: await Promise.all(area.materials.map(readSurface)),
  };
  const used = new Set(hullNames.flatMap((hull) => areaTypesOf(hullAreas[hull] ?? [])));
  for (const type of used) {
    if (!areas[type]) {
      notes.push(`faction ${faction}: no area of type ${type}, so it takes the hull's paint`);
      continue;
    }
    paint.areas ??= {};
    paint.areas[type] = {
      glow: colors[areas[type].glow],
      materials: await Promise.all(areas[type].materials.map(readSurface)),
    };
  }
  return paint;
}

const factions = {};
for (const faction of new Set(pairs.map(([, name]) => name))) {
  try {
    const file = recordFile('factions', faction);
    if (!file) throw new Error('no faction file');
    const bytes = await open(file);
    const colors = parseFactionColors(bytes);
    factionLogos[faction] = parseFactionLogos(bytes);
    if (colors) factionColors[faction] = colors;
    factionPlanes[faction] = parseFactionPlanes(bytes);
    factionSpots[faction] = parseFactionSpotlights(bytes);
    factionGroups[faction] = parseFactionGroups(bytes);
    inserts[faction] = parseResPathInsert(bytes);
    const worn = pairs
      .filter(([, name]) => name === faction)
      .map(([hull]) => hull);
    const paint = await factionPaint(faction, bytes, worn);
    if (paint) factions[faction] = paint;
  } catch (error) {
    problems.push(`faction ${faction}: ${error.message}`);
  }
}

const paintPlan = await planPaints({
  tables,
  types,
  bodies: bodyNames,
  hullParts,
  inserts,
  factions,
  open,
  exists,
  recordFile,
  factionPaint,
  readSurface,
  problems,
});
const designPlan = await planDesigns({ tables, types, exists, readSurface, problems });
const typeKeys = new Set(pairs.map(([hull, faction]) => `${hull}__${faction}`));
for (const faction of new Set(paintPlan.skinPairs.map(([, name]) => name))) {
  if (faction in factionLogos) continue;
  try {
    const bytes = await open(recordFile('factions', faction));
    const colors = parseFactionColors(bytes);
    factionLogos[faction] = parseFactionLogos(bytes);
    if (colors) factionColors[faction] = colors;
    factionPlanes[faction] = parseFactionPlanes(bytes);
    factionSpots[faction] = parseFactionSpotlights(bytes);
    factionGroups[faction] = parseFactionGroups(bytes);
  } catch (error) {
    problems.push(`SKIN faction ${faction}: ${error.message}`);
  }
}
const lookPairs = [
  ...pairs,
  ...paintPlan.skinPairs.filter(([hull, faction]) => !typeKeys.has(`${hull}__${faction}`)),
];
const decalAliases = {};
for (const [hullName, faction] of lookPairs) {
  const hull = hullDecals[hullName];
  const key = `${hullName}__${faction}`;
  if (!hull || key in decalPicks) continue;
  const picked = pickDecals(
    hull.sets,
    hull.centre,
    hull.size,
    factionLogos[faction] ?? {},
    factionGroups[faction]
  );
  if (picked.length === 0) continue;
  const same = typeKeys.has(key)
    ? undefined
    : pairs.find(
        ([name, own]) =>
          name === hullName &&
          JSON.stringify(decalPicks[`${name}__${own}`]) === JSON.stringify(picked)
      );
  if (same) decalAliases[key] = `${same[0]}__${same[1]}`;
  else decalPicks[key] = picked;
}

for (const [hullName, faction] of pairs) {
  const parts = hullParts[hullName];
  if (!parts) continue;
  const worn = parts.map((set) => set && factionSet(set, inserts[faction], exists));
  const own = worn.some((set, i) => set !== parts[i]);
  for (const set of worn) if (set) sets.set(set.name, set);
  hulls[own ? `${hullName}__${faction}` : hullName] = worn.map((set) => set?.name ?? null);
}
for (const { set } of turretModels.values()) sets.set(set.name, set);
for (const set of paintPlan.sets) sets.set(set.name, set);

const raw = join(out, '.raw');
await mkdir(raw, { recursive: true });
const manifest = [];
async function addToManifest(set) {
  const entry = { name: set.name };
  for (const key of SET_MAPS) {
    entry[key] = null;
    if (!set[key]) continue;
    try {
      const file = join(raw, `${set.name}_${key}.dds`);
      await writeFile(file, await open(set[key]));
      entry[key] = file;
    } catch (error) {
      problems.push(`${set.name} ${key}: ${error.message}`);
    }
  }
  manifest.push(entry);
}
for (const set of sets.values()) await addToManifest(set);
await writeFile(join(raw, 'manifest.json'), JSON.stringify(manifest));
const decalManifest = [];
const decalFiles = new Map();
const decalPath = async (resPath) => {
  if (!decalFiles.has(resPath)) {
    const file = join(raw, `decal_${decalFiles.size}.dds`);
    await writeFile(file, await open(resPath));
    decalFiles.set(resPath, file);
  }
  return decalFiles.get(resPath);
};
const decalAtlases = {};
const bodyAtlases = new Map();
for (const [hullName, picked] of Object.entries(decalPicks)) {
  const drawnFrom = JSON.stringify(
    picked.map(({ albedo, mask, fresnel, normal, roughness }) => [albedo, mask, fresnel, normal, roughness])
  );
  decalAtlases[hullName] = hullName;
  if (isBody(hullName.split('__')[0])) {
    if (!bodyAtlases.has(drawnFrom)) bodyAtlases.set(drawnFrom, hullName);
    decalAtlases[hullName] = bodyAtlases.get(drawnFrom);
    if (decalAtlases[hullName] !== hullName) continue;
  }
  try {
    const items = [];
    for (const { albedo, mask, fresnel, normal, roughness } of picked)
      items.push({
        albedo: await decalPath(albedo),
        mask: await decalPath(mask),
        fresnel: fresnel ? await decalPath(fresnel).catch(() => null) : null,
        normal: normal ? await decalPath(normal).catch(() => null) : null,
        roughness: roughness ? await decalPath(roughness).catch(() => null) : null,
      });
    decalManifest.push({ name: hullName, items });
  } catch (error) {
    delete decalPicks[hullName];
    problems.push(`${hullName}: its decal textures could not be read (${error.message})`);
  }
}
await writeFile(join(raw, 'decals.json'), JSON.stringify(decalManifest));
async function textureManifest(kind, paths, prefix = '') {
  const listed = [];
  for (const resPath of paths) {
    const alpha = resPath.endsWith(ALPHA_MAP);
    const face = resPath.match(/#cube([0-5])$/)?.[1];
    const volume = resPath.includes(VOLUME_MAP);
    const channels = resPath.match(/#volume-([xyzw]{3})$/)?.[1];
    const source = resPath.replace(/#(alpha|cube[0-5]|volume(-[xyzw]{3})?)$/, '');
    try {
      const file = join(raw, `${kind}_${listed.length}.dds`);
      await writeFile(file, eightBit(await open(source)));
      listed.push({
        name: `${prefix}${planeFileName(source)}${resPath.slice(source.length).replace('#', '-')}`,
        resPath,
        file,
        ...(alpha ? { alpha } : {}),
        ...(face ? { face: Number(face) } : {}),
        ...(volume ? { volume } : {}),
        ...(channels ? { channels: [...channels].map((name) => 'xyzw'.indexOf(name)) } : {}),
      });
    } catch (error) {
      problems.push(`${kind} texture ${resPath}: ${error.message}`);
    }
  }
  await writeFile(join(raw, `${kind}s.json`), JSON.stringify(listed));
  return listed;
}

async function textureFiles(kind, listed, folder = `${kind}s`) {
  const files = new Map();
  const hashed = new Map();
  for (const { name, resPath } of listed) {
    if (!hashed.has(name)) {
      if (!existsSync(join(out, folder, `${name}.webp`))) {
        problems.push(`${kind} texture ${resPath}: it could not be converted`);
        continue;
      }
      hashed.set(name, await hashedFile(folder, name));
    }
    files.set(resPath, hashed.get(name));
  }
  return files;
}

const NOISE_MAPS = {
  dust: `res:/dx9/model/shared/dirtdetailnoise.dds${ALPHA_MAP}`,
  heat: `${GLOW_NOISE}${ALPHA_MAP}`,
};
const lookLightPicks = {};
for (const [hullName, faction] of lookPairs) {
  const [hull, groups] = [hullLookLights[hullName], factionGroups[faction]];
  const picked = hull && groups ? pickLookLights(hull, groups) : null;
  if (picked) lookLightPicks[`${hullName}__${faction}`] = picked;
}
const banners = {};
for (const [hullName, faction] of pairs) {
  const pick = bannerPicks[hullName];
  const worn =
    pick && pickBanners(pick, factionGroups[faction] ?? [], hullBoneParts[hullName]);
  if (worn) (banners[hullName] ??= {})[faction] = worn;
}
let bannerLook = null;
try {
  if (Object.keys(banners).length > 0)
    bannerLook = bannerShader(await open(BANNER_SHADER_FILE));
} catch (error) {
  problems.push(`${error.message}, so no logo banner is drawn`);
}
const planeManifest = await textureManifest('plane', [
  ...new Set([
    ...planeTextures([
      ...Object.values(planePicks),
      ...Object.values(glowPicks),
      ...Object.values(lookLightPicks).flatMap(({ planes, glows }) => [planes, glows]),
    ]),
    ...paintPlan.masks,
    ...Object.values(NOISE_MAPS),
    ...finishTextures(hullFinishes),
    ...(bannerLook?.maps ?? []),
  ]),
]);
const maskManifest = await textureManifest('mask', designPlan.masks, 'mask-');
const normalMapManifest = await textureManifest('normal', [
  ...new Set(Object.values(shipHulls).flatMap((hull) => hull.normalMaps)),
]);
const occlusionManifest = [];
for (const [name, open] of Object.entries(hullOcclusion)) {
  const { wide, high, bytes } = occlusionRows(open);
  const file = join(raw, `occlusion_${occlusionManifest.length}.bin`);
  await writeFile(file, bytes);
  occlusionManifest.push({ name, file, wide, high });
}
await writeFile(join(raw, 'occlusion.json'), JSON.stringify(occlusionManifest));
await rm(join(out, 'occlusion'), { recursive: true, force: true });
const {
  picked: effectDraws,
  riders: effectRiders,
  opaques: effectOpaques,
  problems: effectPickProblems,
} = await pickEffects({
  reader: effectReader,
  picks: effectPicks,
  types: lookPairs,
  factionGroups,
  factionColors,
  bones: hullBones,
  parts: hullBoneParts,
  pointLit: Object.keys(lightPicks),
});
problems.push(...effectPickProblems);
const { built: opaqueBuilt, problems: opaqueProblems } = await readOpaqueModels({
  models: opaqueModels(effectOpaques),
  open,
  readGr2,
  out,
});
problems.push(...opaqueProblems);
for (const { set } of opaqueBuilt.values()) {
  if (sets.has(set.name)) continue;
  sets.set(set.name, set);
  await addToManifest(set);
}
await writeFile(join(raw, 'manifest.json'), JSON.stringify(manifest));
const {
  picked: smartPicked,
  inWarp: smartInWarp,
  lamps: smartLamps,
  riders: smartRiders,
  problems: smartPickProblems,
} = await pickSmartLights({
  reader: effectReader,
  picks: smartPicks,
  types: lookPairs,
  factionGroups,
  factionColors,
  bones: hullBones,
  parts: hullBoneParts,
});
problems.push(...smartPickProblems);
const {
  pointLights,
  pointCones,
  spotLights,
  spotCones,
  planeLights,
  lightInners,
  lightWaves,
  everyLights,
  riders: lampRiders,
  problems: pointLightProblems,
} = await pickPointLights({
  reader: effectReader,
  picks: lightPicks,
  types: lookPairs,
  factionGroups,
  factionColors,
  bones: hullBones,
  parts: hullBoneParts,
  lamps: smartLamps,
});
problems.push(...pointLightProblems);
const siegeDrawn = await pickEffects({
  reader: effectReader,
  picks: effectPicks,
  types: lookPairs,
  factionGroups,
  factionColors,
  bones: hullBones,
  parts: hullBoneParts,
  pointLit: Object.keys(lightPicks),
  held: IN_SIEGE,
});
const speedDrawn = [];
for (const held of [AT_SPEED, IN_WARP])
  speedDrawn.push(
    await pickEffects({
      reader: effectReader,
      picks: effectPicks,
      types: lookPairs,
      factionGroups,
      factionColors,
      bones: hullBones,
      parts: hullBoneParts,
      pointLit: Object.keys(lightPicks),
      held,
    })
  );
const [fastDrawn, warpDrawn] = speedDrawn;
const siegeLit = await pickPointLights({
  reader: effectReader,
  picks: lightPicks,
  types: lookPairs,
  factionGroups,
  factionColors,
  bones: hullBones,
  parts: hullBoneParts,
  lamps: smartLamps,
  held: IN_SIEGE,
});
const atRestProblems = new Set([...effectPickProblems, ...pointLightProblems]);
problems.push(
  ...[...siegeDrawn.problems, ...siegeLit.problems]
    .filter((problem) => !atRestProblems.has(problem))
    .map((problem) => `in siege, ${problem}`)
);
async function savedClips(folder, name, rows) {
  const bytes = JSON.stringify(rows);
  const hash = createHash('md5').update(bytes).digest('hex').slice(0, 8);
  await mkdir(join(out, folder), { recursive: true });
  await writeFile(join(out, folder, `${name}.${hash}.json`), bytes);
  return `${name}.${hash}`;
}
for (const [hullName, deriver] of Object.entries(derivers)) {
  const { moves, stances, warp, siege } = deriver.finish();
  hullMoves[hullName] = moves;
  if (siege) hullSiegeRows[hullName] = siege;
  else if (hullSiegeRows[hullName]) {
    delete hullSiegeRows[hullName];
    problems.push(`${hullName}: its siege pose is left out (more than 64 moving parts)`);
  }
  if (stances) hullStances[hullName] = await savedClips('stances', hullName, stances);
  if (warp) hullWarps[hullName] = await savedClips('warps', hullName, warp);
  derivedCount += deriver.count();
}
for (const spun of spinDerivers) derivedCount += spun.count();
for (const [hullName, siege] of Object.entries(hullSiegeRows))
  hullSiege[hullName] = await savedClips('siege', hullName, siege);
if (glowsDropped.length > 0)
  problems.push(
    `glow decals left out on ${listed(glowsDropped)}: the faintest, past the ${MAX_GLOWS} decals and ${MAX_GLOW_PAIRS} pairs of textures a hull may carry`
  );
const flownHulls = new Set(typeHulls.values());
problems.push(
  ...unflownProblems('point lights', POINT_LIGHTS_OFF, flownHulls),
  ...unflownProblems('glow decals', GLOW_DECALS_OFF, flownHulls)
);
const riderPicks = gatherRiders({
  effects: effectRiders,
  smart: smartRiders,
  lamps: lampRiders,
  frames: { ...smartPicks, ...effectPicks, ...lightPicks },
});
const siegeRiderPicks = gatherRiders({
  effects: siegeDrawn.riders,
  smart: smartRiders,
  lamps: siegeLit.riders,
  frames: { ...smartPicks, ...effectPicks, ...lightPicks },
});
const speedRiderPicks = speedDrawn.map(({ riders }) =>
  gatherRiders({
    effects: riders,
    smart: smartRiders,
    lamps: lampRiders,
    frames: { ...smartPicks, ...effectPicks, ...lightPicks },
  })
);
const smartParts = smartLightMeshes({
  ...smartPicked,
  ...Object.fromEntries(Object.entries(smartInWarp).map(([hull, pick]) => [`${hull}__warp`, pick])),
  ...Object.fromEntries(
    Object.entries(riderPicks).map(([key, pick]) => [
      key,
      { factions: { all: { beams: pick.layers } } },
    ])
  ),
  ...Object.fromEntries(
    Object.entries(siegeRiderPicks).map(([key, pick]) => [
      `${key}__siege`,
      { factions: { all: { beams: pick.layers } } },
    ])
  ),
  ...Object.fromEntries(
    speedRiderPicks.flatMap((picks, i) =>
      Object.entries(picks).map(([key, pick]) => [
        `${key}__speed${i}`,
        { factions: { all: { beams: pick.layers } } },
      ])
    )
  ),
});
const particleRows = createParticleReader(open, exists);
const missed = (why) => !/^a Tr2Gpu\w+Emitter$/.test(why);
const fogPicked = {};
const warpFogPicked = {};
const fogLeft = new Map();
const flamePicked = {};
const warpFlamePicked = {};
const flameLeft = new Map();
const emitterPicked = {};
const warpEmitterPicked = {};
const emitterLeft = new Map();
const firedPicked = {};
const siegeFogPicked = {};
const siegeFlamePicked = {};
const siegeEmitterPicked = {};
const eventPicked = Object.fromEntries(Object.keys(EVENTS).map((event) => [event, {}]));
const shownPicked = { siege: {}, warp: {} };
for (const [hull, picks] of Object.entries(effectPicks)) {
  const { sets, controllers, locatorSets, radius, centre, size } = picks;
  const {
    rows,
    siegeRows,
    fired,
    onEvent,
    shownHeld,
    problems: rowProblems,
  } = await particleRows({
    sets: sets.filter((set) => !set.unreadable),
    controllers,
    locatorSets,
    radius,
  });
  for (const problem of rowProblems) problems.push(`${hull}: fog: ${problem}`);
  const wearers = new Set(
    pairs
      .filter(([name]) => name === hull)
      .map(([, faction]) => faction)
  );
  for (const faction of wearers) {
    const groups = factionGroups[faction] ?? [];
    const worn = rows.filter((row) => row.groups.some((group) => groups.includes(group)));
    const cpu = worn.filter((row) => row.emitterKinds.some((name) => !name.startsWith('Tr2Gpu')));
    const { draws, skipped } = fogEntry(cpu, centre, size);
    for (const why of skipped.filter(missed))
      fogLeft.set(why, (fogLeft.get(why) ?? new Set()).add(hull));
    if (draws.length > 0) fogPicked[`${hull}__${faction}`] = { draws };
    const inWarp = fogEntry(cpu, centre, size, true).draws;
    if (JSON.stringify(inWarp) !== JSON.stringify(draws))
      warpFogPicked[`${hull}__${faction}`] = { draws: inWarp };
    const colors = factionColors[faction] ?? {};
    const { skipped: flameSkipped, ...flames } = flameEntry(cpu, centre, size, false, colors);
    for (const why of flameSkipped.filter(missed))
      flameLeft.set(why, (flameLeft.get(why) ?? new Set()).add(hull));
    if (flames.draws.length + flames.masks.length > 0) flamePicked[`${hull}__${faction}`] = flames;
    const { skipped: _, ...warpFlames } = flameEntry(cpu, centre, size, true, colors);
    if (JSON.stringify(warpFlames) !== JSON.stringify(flames))
      warpFlamePicked[`${hull}__${faction}`] = warpFlames;
    const { emitters, skipped: emitterSkipped } = emitterEntry(worn, false, colors);
    for (const why of emitterSkipped)
      emitterLeft.set(why, (emitterLeft.get(why) ?? new Set()).add(hull));
    if (emitters.length > 0) emitterPicked[`${hull}__${faction}`] = { centre, size, emitters };
    const warped = emitterEntry(worn, true, colors).emitters;
    if (JSON.stringify(warped) !== JSON.stringify(emitters))
      warpEmitterPicked[`${hull}__${faction}`] = { centre, size, emitters: warped };
    const bursts = firedEntry(
      fired.filter((burst) => burst.groups.some((group) => groups.includes(group)))
    );
    if (bursts.length > 0) firedPicked[`${hull}__${faction}`] = { centre, size, emitters: bursts };
    const wornSiege = siegeRows.filter((row) => row.groups.some((group) => groups.includes(group)));
    const cpuSiege = wornSiege.filter((row) =>
      row.emitterKinds.some((name) => !name.startsWith('Tr2Gpu'))
    );
    const siegeFog = fogEntry(cpuSiege, centre, size).draws;
    if (JSON.stringify(siegeFog) !== JSON.stringify(draws))
      siegeFogPicked[`${hull}__${faction}`] = { draws: siegeFog };
    const { skipped: __, ...siegeFlames } = flameEntry(cpuSiege, centre, size, false, colors);
    if (JSON.stringify(siegeFlames) !== JSON.stringify(flames))
      siegeFlamePicked[`${hull}__${faction}`] = siegeFlames;
    const sieged = emitterEntry(wornSiege, false, colors).emitters;
    if (JSON.stringify(sieged) !== JSON.stringify(emitters))
      siegeEmitterPicked[`${hull}__${faction}`] = { centre, size, emitters: sieged };
    for (const [picked, found] of [
      [eventPicked, onEvent],
      [shownPicked, shownHeld],
    ])
      for (const [event, all] of Object.entries(found)) {
        const timed = firedEntry(
          all.filter((burst) => burst.groups.some((group) => groups.includes(group)))
        );
        if (timed.length > 0)
          picked[event][`${hull}__${faction}`] = { centre, size, emitters: timed };
      }
  }
}
for (const [why, hulls] of fogLeft) problems.push(`fog not drawn on ${listed([...hulls])}: ${why}`);
for (const [why, hulls] of flameLeft)
  problems.push(`flames not drawn on ${listed([...hulls])}: ${why}`);
for (const [why, hulls] of emitterLeft)
  problems.push(`particles not drawn on ${listed([...hulls])}: ${why}`);
const emitterMaps = emitterTextures([
  ...Object.values(emitterPicked),
  ...Object.values(warpEmitterPicked),
  ...Object.values(firedPicked),
  ...Object.values(siegeEmitterPicked),
  ...[eventPicked, shownPicked].flatMap(Object.values).flatMap(Object.values),
]);
const volumeManifest = await textureManifest(
  'volume',
  [GPU_NOISE],
  'volume-'
);
const fogManifest = await textureManifest(
  'fog',
  [
    ...new Set([
      ...emitterMaps.filter((map) => map !== GPU_NOISE),
      ...fogTextures([
        ...Object.values(fogPicked),
        ...Object.values(warpFogPicked),
        ...Object.values(flamePicked),
        ...Object.values(warpFlamePicked),
        ...Object.values(siegeFogPicked),
        ...Object.values(siegeFlamePicked),
      ]),
    ]),
  ],
  'fog-'
);
const raceLooks = {};
for (const race of new Set(
  Object.keys(hullBoosters).flatMap((hull) => Object.values(boosterRaces[hull] ?? {}))
)) {
  try {
    const look = boosterLook(
      raceBooster(await open(`res:/dx9/model/spaceobjectfactory/races/${race}.black`))
    );
    if (look) raceLooks[race] = look;
    else
      problems.push(
        `booster race ${race}: it names no flame maps, so it keeps the old engine glow`
      );
  } catch (error) {
    problems.push(`booster race ${race}: ${error.message}, so it keeps the old engine glow`);
  }
}
const boosterManifest = await textureManifest(
  'booster',
  Object.keys(raceLooks).length > 0 ? boosterTextures(raceLooks, BOOSTER_SPRITE) : [],
  'booster-'
);
const boosterNoise = {};
try {
  boosterNoise.glow = glowNoise(await open(GLOW_NOISE));
  boosterNoise.flame = flameNoise(await open(FLAME_NOISE));
} catch (error) {
  problems.push(`booster noise: ${error.message}, so every hull keeps the old engine glow`);
}
await writeFile(join(raw, 'fogs.json'), JSON.stringify([...fogManifest, ...boosterManifest]));
const drawnEffects = [effectDraws, siegeDrawn.picked, fastDrawn.picked, warpDrawn.picked].flatMap(Object.values).flatMap((pick) =>
  pick.sets.map((set) => set.draws)
);
const effectGeometry = new Map();
for (const path of new Set([...effectMeshes(drawnEffects), ...smartParts.meshes])) {
  try {
    effectGeometry.set(path, await effectReader.mesh(path));
  } catch (error) {
    problems.push(`effect mesh ${path}: ${error.message}`);
  }
}
const spotlightPicks = {};
for (const [hullName, faction] of lookPairs) {
  const hull = hullSpotlights[hullName];
  const key = `${hullName}__${faction}`;
  if (!hull || key in spotlightPicks) continue;
  const picked = pickSpotlights({
    ...hull,
    colors: factionColors[faction] ?? {},
    factionSpots: factionSpots[faction] ?? {},
    groups: factionGroups[faction],
  });
  if (picked.length > 0) spotlightPicks[key] = picked;
}
const effectManifest = await textureManifest('effect', [
  ...new Set([
    ...effectTextures(drawnEffects),
    ...hullEffectTextures(hullFxPicks),
    ...smartParts.textures,
    ...spotlightTextures(Object.values(spotlightPicks)),
    ...weaponTextures(weapons),
    ...moduleTextures(moduleLooks),
  ]),
]);
const backdropManifest = [];
const backdropRaw = async (name, pixels, size, channels, resize) => {
  const file = join(raw, `${name}.raw`);
  await writeFile(file, pixels);
  backdropManifest.push({ name, file, size, channels, resize });
};
const cubeRaw = async (name, file, size, faceSize = NEBULA_FACE_SIZE) => {
  const faces = levelSeams(nebulaFaces(await open(file), size), size);
  for (const [i, face] of faces.entries())
    await backdropRaw(`${name}-${i}`, face, size, 3, faceSize);
};
await cubeRaw('nebula', NEBULA_FILE, NEBULA_SIZE);
await cubeRaw('studio', STUDIO_FILE, NEBULA_SIZE, STUDIO_FACE_SIZE);
for (const [name, file] of Object.entries(SKIES)) await cubeRaw(`sky-${name}`, file, SKY_SIZE);
await backdropRaw('grid', gridPixels(await open(GRID_FILE)), GRID_SIZE, 1, null);
await writeFile(join(raw, 'backdrop.json'), JSON.stringify(backdropManifest));
execFileSync(
  'uv',
  [
    'run',
    '--quiet',
    '--with',
    'texture2ddecoder',
    '--with',
    'pillow',
    '--with',
    'numpy',
    join(dirname(fileURLToPath(import.meta.url)), 'convert.py'),
    join(cacheDir, 'converted'),
    String(jobCount()),
    join(raw, 'manifest.json'),
    join(out, 'sets'),
    join(raw, 'decals.json'),
    join(out, 'decals'),
    join(raw, 'planes.json'),
    join(out, 'planes'),
    join(raw, 'effects.json'),
    join(out, 'effects'),
    join(raw, 'occlusion.json'),
    join(out, 'occlusion'),
    join(raw, 'normals.json'),
    join(out, 'normals'),
    join(raw, 'backdrop.json'),
    join(out, 'backdrop'),
    join(raw, 'fogs.json'),
    join(out, 'effects'),
    join(raw, 'volumes.json'),
    join(out, 'effects'),
    join(raw, 'masks.json'),
    join(out, 'planes'),
  ],
  { stdio: 'inherit' }
);

async function hashedFile(folder, name, suffix = '') {
  const file = join(out, folder, `${name}${suffix}.webp`);
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, folder, `${name}.${hash}${suffix}.webp`));
  return `${name}.${hash}${suffix}`;
}

const hashed = new Map();
const normals = {};
const surfaceFiles = {};
for (const { name } of manifest) {
  const set = await hashedFile('sets', name);
  hashed.set(name, set);
  for (const [suffix, files] of [
    ['n', normals],
    ['s', surfaceFiles],
  ]) {
    if (!existsSync(join(out, 'sets', `${name}.${suffix}.webp`))) continue;
    files[set] = await hashedFile('sets', name, `.${suffix}`);
  }
}
for (const [key, { set, ...model }] of opaqueBuilt) {
  const file = hashed.get(set.name);
  opaqueBuilt.set(key, {
    ...model,
    set: file,
    ...(normals[file] ? { normal: normals[file] } : {}),
    ...(surfaceFiles[file] ? { surface: surfaceFiles[file] } : {}),
  });
}
const opaqueParts = {};
for (const [key, entry] of Object.entries(opaqueEntries(effectOpaques, opaqueBuilt))) {
  const [hull, faction] = key.split('__');
  const text = JSON.stringify(entry);
  const file = `opaque-${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'turrets', `${file}.json`), text);
  (opaqueParts[hull] ??= {})[faction] = file;
}
for (const [graphic, { set, ...model }] of turretModels) {
  const file = hashed.get(set.name);
  const normal = normals[file];
  const surface = surfaceFiles[file];
  delete normals[file];
  delete surfaceFiles[file];
  turretModels.set(graphic, {
    ...model,
    set: file,
    ...(normal ? { normal } : {}),
    ...(surface ? { surface } : {}),
  });
}
const decalEntries = {};
const decalSurfaces = {};
const atlasFiles = {};
for (const { name } of decalManifest) {
  if (!existsSync(join(out, 'decals', `${name}.webp`))) {
    problems.push(`${name}: its decal atlas could not be built`);
    continue;
  }
  atlasFiles[name] = {
    file: await hashedFile('decals', name),
    surface: existsSync(join(out, 'decals', `${name}.s.webp`))
      ? await hashedFile('decals', name, '.s')
      : null,
  };
}
for (const [name, picked] of Object.entries(decalPicks)) {
  const atlas = atlasFiles[decalAtlases[name]];
  if (!atlas) continue;
  decalEntries[name] = {
    file: atlas.file,
    items: picked.map(({ rows, axis }) => ({ rows, axis })),
  };
  if (atlas.surface)
    decalSurfaces[name] = { file: atlas.surface, repeats: picked.map(({ repeats }) => repeats) };
}
const planeFiles = await textureFiles('plane', planeManifest);
const noise = Object.fromEntries(
  Object.entries(NOISE_MAPS).flatMap(([name, path]) =>
    planeFiles.has(path) ? [[name, planeFiles.get(path)]] : []
  )
);
if (bannerLook) {
  const maps = bannerLook.maps.map((resPath) => planeFiles.get(resPath));
  bannerLook = maps.includes(undefined) ? null : { ...bannerLook, maps };
}
const {
  planes,
  tints: planeColors,
  problems: planeProblems,
} = planeEntries(planePicks, planeFiles, lookPairs, factionColors, factionPlanes);
problems.push(...planeProblems);
const {
  haze,
  tints: hazeColors,
  problems: hazeProblems,
} = hazeEntries(hazePicks, lookPairs, factionColors);
problems.push(...hazeProblems);
const {
  planes: glows,
  tints: glowTints,
  problems: glowProblems,
} = planeEntries(glowPicks, planeFiles, lookPairs, factionColors, {}, 'glow decal');
problems.push(...glowProblems);
const effectFiles = await textureFiles('effect', effectManifest);
problems.push(
  ...(await writeWeapons({ weapons, models: turretModels, files: effectFiles, out }))
);
const shapes = splitTables({ shapes: hullShapes, cloakStarts: hullVeils });
const moduleFiles = await writeModuleLooks({
  looks: moduleLooks,
  ships: shipRaces,
  shapes: shapes.main.shapes,
  veils: shapes.main.cloakStarts,
  files: effectFiles,
  out,
});
problems.push(...moduleFiles.problems);
const modules = moduleIndex(tables);
const turretText = JSON.stringify({
  ...turretIndex(turretFiles, turretModels),
  modules: {
    ...modules,
    cycles: { ...modules.cycles, ...firingCycles(tables, [...guns, ...tools]) },
    files: moduleFiles.files,
  },
});
const turretIndexFile = `index.${createHash('md5').update(turretText).digest('hex').slice(0, 8)}`;
await writeFile(join(out, 'turrets', `${turretIndexFile}.json`), turretText);
const {
  effects,
  more: effectsMore,
  carried: effectVertices,
  carriedMore: effectMoreVertices,
  problems: effectProblems,
} = effectEntries(effectDraws, effectGeometry, effectFiles);
problems.push(...effectProblems);
const {
  smartLights,
  more: smartMore,
  carried: smartVertices,
  problems: smartLightProblems,
} = smartLightEntries(smartPicked, effectGeometry, effectFiles, effectVertices, effectMoreVertices);
problems.push(...smartLightProblems);
const { riders, problems: riderProblems } = riderEntries(
  riderPicks,
  effectGeometry,
  effectFiles,
  (key) => (effectVertices[key] ?? 0) + (smartVertices[key] ?? 0)
);
problems.push(...riderProblems);
const fogFiles = await textureFiles('fog', fogManifest, 'effects');
const { fog, problems: fogProblems } = fogEntries(fogPicked, fogFiles);
const { fog: fogInWarp, problems: warpFogProblems } = fogEntries(warpFogPicked, fogFiles);
for (const key of Object.keys(warpFogPicked)) {
  const [hull, faction] = key.split('__');
  (fogInWarp[hull] ??= {})[faction] ??= { draws: [] };
}
fogProblems.push(...warpFogProblems.filter((problem) => !fogProblems.includes(problem)));
const { fog: flames, problems: flameProblems } = fogEntries(flamePicked, fogFiles);
const { fog: flamesInWarp, problems: warpFlameProblems } = fogEntries(warpFlamePicked, fogFiles);
for (const key of Object.keys(warpFlamePicked)) {
  const [hull, faction] = key.split('__');
  (flamesInWarp[hull] ??= {})[faction] ??= { draws: [] };
}
const { fog: fogInSiege, problems: siegeFogProblems } = fogEntries(siegeFogPicked, fogFiles);
const { fog: flamesInSiege, problems: siegeFlameProblems } = fogEntries(
  siegeFlamePicked,
  fogFiles
);
for (const [picked, entries] of [
  [siegeFogPicked, fogInSiege],
  [siegeFlamePicked, flamesInSiege],
])
  for (const key of Object.keys(picked)) {
    const [hull, faction] = key.split('__');
    (entries[hull] ??= {})[faction] ??= { draws: [] };
  }
for (const problem of [...siegeFogProblems, ...siegeFlameProblems])
  if (!fogProblems.includes(problem)) fogProblems.push(problem);
for (const problem of [...flameProblems, ...warpFlameProblems])
  if (!fogProblems.includes(problem)) fogProblems.push(problem);
problems.push(...fogProblems);
const emitterFiles = new Map([
  ...fogFiles,
  ...(await textureFiles('volume', volumeManifest, 'effects')),
]);
const { emitters, problems: emitterProblems } = emitterEntries(emitterPicked, emitterFiles);
const { emitters: emittersInWarp, problems: warpEmitterProblems } = emitterEntries(
  warpEmitterPicked,
  emitterFiles
);
const { emitters: emittersFired, problems: firedProblems } = emitterEntries(
  firedPicked,
  emitterFiles
);
const siegeEmitters = emitterEntries(siegeEmitterPicked, emitterFiles);
const entriesOf = (picks) =>
  Object.fromEntries(
    Object.entries(picks).map(([event, picked]) => [event, emitterEntries(picked, emitterFiles)])
  );
const eventEntries = entriesOf(eventPicked);
const shownEntries = entriesOf(shownPicked);
problems.push(
  ...new Set([
    ...emitterProblems,
    ...warpEmitterProblems,
    ...firedProblems,
    ...siegeEmitters.problems,
    ...[eventEntries, shownEntries]
      .flatMap(Object.values)
      .flatMap((entry) => entry.problems),
  ])
);
const boosterFiles = await textureFiles('booster', boosterManifest, 'effects');
const { boosterLooks, problems: boosterProblems } = boosterNoise.flame
  ? boosterEntries({
      looks: raceLooks,
      sprite: BOOSTER_SPRITE,
      files: boosterFiles,
      glow: boosterNoise.glow,
      flame: boosterNoise.flame,
      closeNoise: emitterFiles.get(FLAME_NOISE),
    })
  : { boosterLooks: null, problems: [] };
problems.push(...boosterProblems);
const boosters = {};
for (const [hull, placed] of Object.entries(hullBoosters)) {
  const races = Object.fromEntries(
    Object.entries(boosterRaces[hull] ?? {}).filter(([, race]) => boosterLooks?.races[race])
  );
  if (Object.keys(races).length > 0) boosters[hull] = { ...placed, races };
}
const effectSets = {};
await mkdir(join(out, 'effects'), { recursive: true });
const hullEffectSets = {};
for (const [hull, pick] of Object.entries(hullFxPicks)) {
  const { sets, lost } = hullEffectEntry(pick, effectFiles);
  if (lost > 0) problems.push(`${hull}: ${lost} hull effect layers lack a texture`);
  const text = JSON.stringify(sets);
  const name = `hull-${hull}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  hullEffectSets[hull] = name;
}
for (const [key, sets] of Object.entries(effects)) {
  const text = JSON.stringify(sets);
  const name = `${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  effectSets[key] = name;
}
const { smartLights: warpLights, more: warpMore } = smartLightEntries(
  smartInWarp,
  effectGeometry,
  effectFiles,
  effectVertices,
  effectMoreVertices
);
const smartLightsInWarp = {};
for (const [hull, { factions }] of Object.entries(smartInWarp))
  for (const faction of Object.keys(factions)) {
    const key = `${hull}__${faction}`;
    const sets = [warpLights[hull]?.[faction], warpMore[key]]
      .filter(Boolean)
      .map((entry) => ({ group: 'smart', ...entry }));
    const text = JSON.stringify(sets);
    const name = `warp-${hull}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
    await writeFile(join(out, 'effects', `${name}.json`), text);
    smartLightsInWarp[key] = name;
  }
const moreEffects = {};
for (const key of new Set([...Object.keys(effectsMore), ...Object.keys(smartMore)])) {
  const sets = [
    ...(effectsMore[key] ?? []),
    ...(smartMore[key] ? [{ group: 'smart', ...smartMore[key] }] : []),
  ];
  const text = JSON.stringify(sets);
  const name = `more-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  moreEffects[key] = name;
}
const heldEntries = (drawn, picks) => {
  const entries = effectEntries(drawn.picked, effectGeometry, effectFiles);
  const { riders: ridden } = riderEntries(
    picks,
    effectGeometry,
    effectFiles,
    (key) => (entries.carried[key] ?? 0) + (smartVertices[key] ?? 0)
  );
  return { sets: entries.effects, more: entries.more, ridden };
};
const setsOf = ({ sets, more, ridden }, key) => [
  ...(sets[key] ?? []),
  ...(more[key] ?? []),
  ...(ridden[key] ? [{ group: 'riders', ...ridden[key] }] : []),
];
const keysOf = (...held) => new Set(held.flatMap(Object.values).flatMap(Object.keys));
const atRest = { sets: effects, more: effectsMore, ridden: riders };
const [fast, inWarp] = speedDrawn.map((drawn, i) => heldEntries(drawn, speedRiderPicks[i]));
const effectsInWarp = {};
const warpTimings = new Map();
async function warpTiming(key) {
  const [hull, faction] = key.split('__');
  const pick = effectPicks[hull];
  for (const set of pick.sets) {
    if (!factionGroups[faction]?.includes(set.visibilityGroup) || set.unreadable) continue;
    for (const item of set.items) {
      try {
        const timing = await effectReader.warpTiming(pick.controllers, item, factionColors[faction]);
        if (timing) return timing;
      } catch (error) {
        problems.push(`warp timing ${key}: ${error.message}`);
      }
    }
  }
  return {};
}
for (const key of keysOf(atRest, fast, inWarp)) {
  const rested = JSON.stringify(setsOf(atRest, key));
  const moving = setsOf(fast, key);
  const warping = setsOf(inWarp, key);
  const colored = JSON.stringify(moving) !== JSON.stringify(warping);
  if (!colored && JSON.stringify(moving) === rested) continue;
  if (!warpTimings.has(key)) warpTimings.set(key, await warpTiming(key));
  const text = JSON.stringify({
    fast: moving,
    ...(colored ? { warp: warping } : {}),
    ...warpTimings.get(key),
  });
  const name = `speed-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  effectsInWarp[key] = name;
}
const siegeHeld = heldEntries(siegeDrawn, siegeRiderPicks);
const effectsInSiege = {};
for (const key of keysOf(atRest, siegeHeld)) {
  const text = JSON.stringify(setsOf(siegeHeld, key));
  if (text === JSON.stringify(setsOf(atRest, key))) continue;
  const name = `siege-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  effectsInSiege[key] = name;
}
const changed = (sieged, atRest) =>
  Object.fromEntries(
    [...new Set([...Object.keys(atRest), ...Object.keys(sieged)])].flatMap((hull) => {
      const factions = Object.entries({ ...atRest[hull], ...sieged[hull] }).flatMap(([faction]) => {
        const held = sieged[hull]?.[faction] ?? [];
        const rested = atRest[hull]?.[faction] ?? [];
        return JSON.stringify(held) === JSON.stringify(rested) ? [] : [[faction, held]];
      });
      return factions.length > 0 ? [[hull, Object.fromEntries(factions)]] : [];
    })
  );
const pointLightsInSiege = changed(siegeLit.pointLights, pointLights);
const conesOf = (lights, cones) =>
  Object.fromEntries(
    Object.entries(lights).map(([hull, factions]) => [
      hull,
      Object.fromEntries(
        Object.keys(factions).flatMap((faction) => {
          const own = cones[hull]?.[faction];
          return own ? [[faction, own]] : [];
        })
      ),
    ])
  );
const pointConesInSiege = conesOf(pointLightsInSiege, siegeLit.pointCones);
const spotLightsInSiege = changed(siegeLit.spotLights, spotLights);
const spotConesInSiege = conesOf(spotLightsInSiege, siegeLit.spotCones);
const lightInnersInSiege = changed(siegeLit.lightInners, lightInners);
const wavesInSiege = changed(siegeLit.lightWaves, lightWaves);
const moreLights = {};
for (const [key, lists] of Object.entries(moreLightLists(everyLights, siegeLit.everyLights))) {
  const text = JSON.stringify(lists);
  const name = `lights-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  moreLights[key] = name;
}
const riderSets = {};
for (const [key, entry] of Object.entries(riders)) {
  const text = JSON.stringify(entry);
  const name = `riders-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  riderSets[key] = name;
}
const lookLights = {};
for (const [key, picked] of Object.entries(lookLightPicks)) {
  const [hullName, faction] = key.split('__');
  const text = JSON.stringify(
    lookLightsEntry(picked, planeFiles, factionColors[faction] ?? {}, factionPlanes[faction] ?? {})
  );
  for (const problem of lookLightsProblems(picked, planeFiles)) problems.push(`${key}: ${problem}`);
  const name = `look-${hullName}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  lookLights[key] = name;
}
const spotlights = {};
for (const [key, sets] of Object.entries(spotlightPicks)) {
  const drawn = sets
    .filter((set) => effectFiles.has(set.cone) && effectFiles.has(set.glow))
    .map((set) => ({
      ...set,
      cone: effectFiles.get(set.cone),
      glow: effectFiles.get(set.glow),
    }));
  if (drawn.length < sets.length)
    problems.push(`${key}: a spotlight set lacks its cone or glow texture, so it is not drawn`);
  if (drawn.length === 0) continue;
  const text = JSON.stringify(drawn);
  const name = `spotlights-${key.split('__')[0]}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await writeFile(join(out, 'effects', `${name}.json`), text);
  spotlights[key] = name;
}
const occlusion = {};
for (const { name } of occlusionManifest) {
  if (!existsSync(join(out, 'occlusion', `${name}.webp`))) {
    problems.push(`${name}: its recess shading could not be written`);
    continue;
  }
  occlusion[name] = {
    file: await hashedFile('occlusion', name),
    vertices: hullOcclusion[name].length,
  };
}
const normalMapFiles = await textureFiles('normal', normalMapManifest);
for (const [hullName, ship] of Object.entries(shipHulls)) {
  const normalMaps = ship.normalMaps.map((resPath) => normalMapFiles.get(resPath));
  if (normalMaps.includes(undefined)) {
    problems.push(`${hullName}: a normal map could not be converted, so it has no hologram`);
    await rm(join(out, 'hulls', `${ship.mesh}.hull`));
    delete shipHulls[hullName];
  } else ship.normalMaps = normalMaps;
}
for (const [typeId, hullName] of Object.entries(shipTypes))
  if (!shipHulls[hullName]) delete shipTypes[typeId];
const byKey = {
  decals: decalEntries,
  decalSurfaces,
  planeTints: planeColors,
  hazeTints: hazeColors,
  glowTints,
  effectSets,
  riderSets,
  moreEffects,
  smartLightsInWarp,
  effectsInSiege,
  spotlights,
  lookLights,
  moreLights,
};
const byHull = {
  pointLights,
  pointCones,
  spotLights,
  spotCones,
  pointLightsInSiege,
  pointConesInSiege,
  spotLightsInSiege,
  spotConesInSiege,
  planeLights,
  lightInners,
  lightInnersInSiege,
  lightWaves,
  lightWavesInSiege: wavesInSiege,
  smartLights,
  opaqueParts,
};
const lookOf = (key) => {
  const [hull, faction] = key.split('__');
  return {
    ...Object.fromEntries(
      Object.entries(byKey).map(([field, map]) => [
        field,
        map[field.startsWith('decal') ? (decalAliases[key] ?? key) : key],
      ])
    ),
    ...Object.fromEntries(
      Object.entries(byHull).map(([field, map]) => [
        field,
        field.startsWith('lightWaves') ? ownWaves(map[hull]?.[faction]) : map[hull]?.[faction],
      ])
    ),
  };
};
const looks = wornLooks(paintPlan.lookKeys, lookOf);
for (const [hull, faction] of lookPairs) {
  const key = `${hull}__${faction}`;
  if (typeKeys.has(key)) continue;
  for (const map of Object.values(byKey)) delete map[key];
  for (const map of Object.values(byHull)) {
    delete map[hull]?.[faction];
    if (map[hull] && Object.keys(map[hull]).length === 0) delete map[hull];
  }
}
const bodyPaints = {};
const paintIndex = await writePaints({
  bodyLooks: bodyPaints,
  looks,
  out,
  plan: paintPlan,
  shipTypes,
  hulls,
  hashed,
  maskFiles: planeFiles,
  normals,
  surfaces: surfaceFiles,
  named: new Set([...opaqueBuilt.values()].flatMap(({ normal, surface }) => [normal, surface])),
  problems,
});
const designIndex = await writeDesigns({
  plan: designPlan,
  maskFiles: await textureFiles('mask', maskManifest, 'planes'),
  out,
});
for (const [hull, parts] of Object.entries(hulls)) {
  hulls[hull] = parts.map((name) => (name === null ? null : (hashed.get(name) ?? null)));
}
await rm(raw, { recursive: true, force: true });

const { main: mainTables, bodies: bodyTables } = splitTables({
  build,
  types,
  flight: Object.fromEntries(
    Object.keys(types).flatMap((typeId) => {
      const flight = flightOf(tables, Number(typeId));
      return flight ? [[typeId, flight]] : [];
    })
  ),
  hulls,
  engines,
  boosters,
  ...(boosterLooks ? { boosterLooks } : {}),
  lights,
  lightTones: hullLightTones,
  lightSizes: hullLightSizes,
  cones,
  spotlights,
  normals,
  surfaces: surfaceFiles,
  areas: hullAreas,
  areaLooks: hullAreaLooks,
  ...(Object.keys(noise).length > 0 ? { noise } : {}),
  finishes: Object.fromEntries(
    Object.entries(hullFinishes).map(([hull, pick]) => [hull, finishesEntry(pick, planeFiles)])
  ),
  spins: hullSpins,
  moves: hullMoves,
  stances: hullStances,
  warps: hullWarps,
  siege: hullSiege,
  decals: decalEntries,
  decalSurfaces,
  ...(bannerLook ? { bannerLook, banners } : {}),
  planes,
  planeTints: planeColors,
  haze,
  hazeTints: hazeColors,
  glows,
  glowTints,
  effectSets,
  hullEffects: hullEffectSets,
  pointLights,
  pointCones,
  spotLights,
  spotCones,
  planeLights,
  smartLights,
  riderSets,
  moreEffects,
  smartLightsInWarp,
  effectsInWarp,
  effectsInSiege,
  pointLightsInSiege,
  pointConesInSiege,
  spotLightsInSiege,
  spotConesInSiege,
  lightInners,
  lightInnersInSiege,
  lightWaves: wavesEntry(lightWaves),
  lightWavesInSiege: wavesEntry(wavesInSiege),
  moreLights,
  lookLights,
  fog,
  fogInWarp,
  flames,
  flamesInWarp,
  emitters,
  emittersInWarp,
  emittersFired,
  fogInSiege,
  flamesInSiege,
  emittersInSiege: siegeEmitters.emitters,
  emittersOnSiege: eventEntries.siege.emitters,
  emittersOnSiegeExit: eventEntries.siegeExit.emitters,
  emittersShownInWarp: shownEntries.warp.emitters,
  emittersShownInSiege: shownEntries.siege.emitters,
  emittersOnWarpExit: eventEntries.warpExit.emitters,
  occlusion,
  factions,
  turrets: hullTurrets,
  turretIndex: turretIndexFile,
  subsystems,
  opaqueParts,
  paints: paintIndex,
  designs: designIndex,
  blockedMaterials: hullBlocked,
});
const bodyFiles = {};
for (const [ship, names] of Object.entries(bodyNames)) {
  const bodies = {};
  for (const name of names) {
    if (!shipHulls[name]) continue;
    const look = { ...bodyTables[name], ...shapes.bodies[name], paints: bodyPaints[name] ?? {} };
    bodies[name.slice(ship.length + 1)] = {
      ...shipHulls[name],
      look: await savedClips('bodies', name, look),
    };
  }
  if (Object.keys(bodies).length < names.length)
    problems.push(`${ship}: ${names.length - Object.keys(bodies).length} bodies are not drawn`);
  const known = Object.fromEntries(
    subsystemsBuilt
      .filter(([, name]) => name.startsWith(`${ship}_s`))
      .map(([typeId, name]) => [typeId, [...name.slice(ship.length).matchAll(/\d/g)].map(Number)])
  );
  bodyFiles[ship] = await savedClips('bodies', ship, { subsystems: known, bodies });
}
const drawnHulls = Object.fromEntries(Object.entries(shipHulls).filter(([name]) => !isBody(name)));
await writeFile(
  join(out, 'ships.json'),
  JSON.stringify({
    build,
    types: shipTypes,
    hulls: drawnHulls,
    ...(Object.keys(bodyFiles).length > 0 ? { bodies: bodyFiles } : {}),
  })
);
await writeFile(join(out, 'skins.json'), JSON.stringify(mainTables));
console.log(
  `${Object.keys(types).length} types, ${Object.keys(hulls).length} hulls, ${sets.size} texture sets, ${Object.keys(factions).length} factions`
);
console.log(
  `${Object.keys(hullSpins).length} hulls with turning parts, ${Object.keys(hullMoves).length} hulls with an idle pose or keyed parts (${loopedHulls} of them moving), ${otherwiseMoving} more whose parts move another way and stay still, ${heldBones} turning bones held still for what is attached to them, ${derivedCount} parts derived for what sits on a moving part off the ship's frame`
);
const missing = await missingFiles(out);
const lost = lostEffects({
  tables,
  files: turretFiles,
  models: turretModels,
  looks: [OVERLAYS, CLOAKS, BURSTS, SHIP_BEAMS].flatMap(Object.keys),
  written: Object.keys(moduleFiles.files),
});
const blocking = [...missing, ...lost];
for (const problem of problems) console.warn(problem);
if (blocking.length > 0) {
  console.warn(`\nDO NOT UPLOAD THIS FOLDER: ${blocking.length} things are lost\n${blocking.join('\n')}`);
  process.exitCode = 1;
}
