import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';
import {
  parseHull,
  readBannerSets,
  readChildSets,
  readHazeSets,
  readLightSets,
  readLocatorSets,
  readControllers,
  readDecalSets,
  readPlaneSets,
  readSpotlightSets,
  readSpriteSets,
} from './blackLights.mjs';
import { detailedMesh, groupsOf, hullFrame, indicesOf, readEngines } from './boosters.mjs';
import { createGr2Reader } from './gr2.mjs';
import { openClient } from './client.mjs';
import { hullAreasOf, readAreas, readMesh, skinnedDecalAreas, unpackNormal } from './mesh.mjs';
import { areaLook, lookIndexes } from './lib/hologramLooks.mjs';
import { hullEffects } from './lib/hologramHullEffects.mjs';
import { finishesOf, GENERIC_FILE, shaderDefaults } from './lib/hologramFinishes.mjs';
import { averageColor } from './lib/hologramAverageColor.mjs';
import { lightsPlanes } from './lib/hologramPointLights.mjs';
import {
  bodyGeometry,
  bodyParts,
  boxFrame,
  drawnSubsystems,
  joinedBanners,
  joinedHull,
} from './lib/hologramSubsystems.mjs';
import { unpackBitKnit2 } from './vendor/bitknit2.mjs';
import { unpackOodle1 } from './vendor/oodle1.mjs';
import { packHull } from './lib/hologramHull.mjs';
import { cloakStarts } from './lib/hologramCloaks.mjs';
import { hullShape } from './lib/hologramModules.mjs';
import { unpackHull } from '../src/hull.ts';
import { createLoopReader, readSpins } from './spins.mjs';
import {
  pickCones,
  coneBones,
  pickLights,
  lightBones,
  lightSizes,
  lightTones,
  spriteLineSprites,
  triangleAreas,
  hullTriangles,
  areaRuns,
  partSets,
} from './lib/hologramSkins.mjs';
import { pickHaze } from './lib/hologramHaze.mjs';
import { pickPlanes, planeBones } from './lib/hologramPlanes.mjs';
import { pickGlows } from './lib/hologramGlows.mjs';
import { otherLampBones } from './lib/hologramLookLights.mjs';
import { cachedShading } from './lib/shadingCache.mjs';
import { restPlaced } from './lib/hologramMoves.mjs';
import { dropFloatingPieces } from '../src/floatingPieces.ts';
import { DISTANCE } from '../src/camera.ts';
import { LOCATOR, turretMounts } from './lib/hologramTurrets.mjs';
import { boosterRows, closeCells, lampScales } from './lib/hologramBoosters.mjs';
import { blockedByType } from './lib/hologramPaints.mjs';

const lightSets = (hull) => [
  ...readSpriteSets(hull),
  ...spriteLineSprites(hull?.spriteLineSets ?? []),
];

function turretJoints(hull, file) {
  if (!hull.isSkinned) return new Map();
  return new Map(
    (file().get('Skeletons')?.[0]?.get('Bones') ?? []).flatMap((bone) => {
      const name = String(bone.get('Name')).toLowerCase();
      const inverse = bone.get('InverseWorldTransform');
      return LOCATOR.test(name) && inverse?.length === 16 ? [[name, inverse]] : [];
    })
  );
}

const { cacheDir, out, client, pointLightsOff, glowDecalsOff } = workerData;
const { open, exists } = await openClient(cacheDir, client);
const readGr2 = createGr2Reader({ unpackBitKnit2, unpackOodle1 });
const playedLoops = createLoopReader(open, exists);

async function savedFile(folder, name, bytes, extension) {
  const hash = createHash('md5').update(bytes).digest('hex').slice(0, 8);
  await mkdir(join(out, folder), { recursive: true });
  await writeFile(join(out, folder, `${name}.${hash}.${extension}`), bytes);
  return `${name}.${hash}`;
}

const once = (read) => {
  let value;
  return () => (value ??= read());
};

function shownHull(packed) {
  const zipped = gunzipSync(packed.bytes);
  return unpackHull(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength));
}

function markedRuns(hull, areas, values, file, show) {
  if (values.every((value) => value === 0)) return null;
  const marked = areas.toReversed().flatMap((area, i) => {
    const part = readMesh(file(), {
      ...hull,
      opaqueAreas: [area],
      decalAreas: [],
      transparentAreas: [],
    });
    return [...part.parts.values()].flat().map((triangle) => ({
      corners: triangle.map((vertex) => part.vertices[vertex].position),
      type: values[areas.length - 1 - i],
    }));
  });
  const shown = show();
  const found = triangleAreas(marked, hullTriangles(shown), shown.step);
  if (found.every((type) => type === 0)) return null;
  return areaRuns(
    found,
    shown.parts.map((part) => part.triangles)
  );
}

function hullAreaRuns(hull, file, show, idOf) {
  const areas = hullAreasOf(hull);
  return markedRuns(hull, areas, areas.map(idOf), file, show);
}

function hullLooks(hull, file, show) {
  const areas = hullAreasOf(hull);
  const decals = new Set(skinnedDecalAreas(hull));
  const { places, looks } = lookIndexes(areas.map((area) => areaLook(area, decals.has(area))));
  const runs = markedRuns(hull, areas, places, file, show);
  return runs && { runs, looks };
}

const defaults = once(async () => shaderDefaults(await open(GENERIC_FILE)));

async function planeLightSets(hull, problems, hullName) {
  if (hull.sof6 !== true) return [];
  const planes = [];
  for (const set of readPlaneSets(hull).filter(lightsPlanes)) {
    const maps = [set.layer1MapResPath, set.layer2MapResPath, set.maskMapResPath];
    try {
      const colors = await Promise.all(
        maps.filter(Boolean).map(async (map) => averageColor(await open(map)))
      );
      planes.push({
        visibilityGroup: set.visibilityGroup,
        items: set.items.filter((item) => !item.unreadable),
        average: [0, 1, 2].map((i) => colors.reduce((product, color) => product * color[i], 1)),
      });
    } catch (error) {
      problems.push(`${hullName}: a plane set's lights are left out (${error.message})`);
    }
  }
  return planes;
}

const hullBytesOf = (name) => open(`res:/dx9/model/spaceobjectfactory/hulls/${name}.black`);

async function bannerSets(hullName, hull, problems) {
  const names = drawnSubsystems(hullName, hullAreasOf(hull));
  try {
    const subsystems = await Promise.all(
      names.map(async (name) =>
        parseHull(await hullBytesOf(name))
      )
    );
    return [...readBannerSets(hull), ...joinedBanners(subsystems)];
  } catch (error) {
    problems.push(`${hullName}: its subsystems' logo banners could not be read (${error.message})`);
    return readBannerSets(hull);
  }
}

async function openHull(hullName) {
  const names = bodyParts(hullName);
  if (!names) {
    const bytes = await hullBytesOf(hullName);
    const hull = parseHull(bytes);
    const geometry = await open(hull.geometryResFilePath);
    return { hull, file: once(() => readGr2(geometry)), hazeOf: () => readHazeSets(bytes) };
  }
  const parts = (await Promise.all(names.map(hullBytesOf))).map((bytes) => ({
    ...parseHull(bytes),
    hazeSets: readHazeSets(bytes),
  }));
  const geometry = await open(bodyGeometry(parts, names));
  const file = once(() => readGr2(geometry));
  const vertices = detailedMesh(file().get('Meshes')).get('PrimaryVertexData').get('Vertices');
  const hull = {
    ...joinedHull(parts),
    frame: boxFrame(vertices.map((vertex) => vertex.get('Position'))),
  };
  return { hull, file, hazeOf: () => hull.hazeSets };
}

async function readHull(hullName) {
  const problems = [];
  const found = { problems };
  try {
    const { hull, file, hazeOf } = await openHull(hullName);
    const mesh = readMesh(file(), hull);
    const packed = packHull(mesh);
    const shown = once(() => shownHull(packed));
    found.shipHull = {
      mesh: await savedFile('hulls', hullName, packed.bytes, 'hull'),
      normalMaps: packed.normalMaps,
    };
    const shape = hullShape(hull, mesh.vertices.map((vertex) => vertex.position));
    if (shape) found.shape = shape;
    const veil = cloakStarts(hull.boundingSphere, readLocatorSets(hull));
    if (veil) found.veil = veil;
    found.engines = readEngines(file, hull);
    const { centre, size } = hullFrame(hull);
    const banners = await bannerSets(hullName, hull, problems);
    if (banners.length > 0) found.banners = { sets: banners, centre, size };
    const boosters = boosterRows(hull.booster?.items, centre, size, found.engines);
    if (boosters.length > 0)
      found.boosters = {
        items: boosters,
        closeCells: closeCells(hull.booster?.items),
        lampScales: lampScales(hull.booster?.items),
      };
    try {
      const sets = readSpotlightSets(hull);
      const picked = pickCones(sets, centre, size);
      if (picked.length > 0) found.cones = picked;
      if (sets.length > 0) found.spotlights = { sets, sof6: hull.sof6 === true, centre, size };
    } catch (error) {
      problems.push(`${hullName}: its spotlights could not be read (${error.message})`);
    }
    let lamps = [];
    try {
      lamps = lightSets(hull);
      found.lights = pickLights(lamps, centre, size, DISTANCE * hull.boundingSphere[3]);
      if (found.lights.length > 0) found.lightSizes = lightSizes(lamps, size);
      const tones = lightTones(lamps, hull.sof6 === true);
      if (tones) found.lightTones = tones;
    } catch (error) {
      found.lights = [];
      problems.push(`${hullName}: its lights could not be read (${error.message})`);
    }
    try {
      found.decals = { sets: readDecalSets(hull), centre, size };
      if (!glowDecalsOff.includes(hullName)) {
        const picked = pickGlows(found.decals.sets, centre, size);
        if (picked.sets.length > 0) found.glows = picked;
        if (picked.dropped > 0) found.glowsDropped = true;
      }
    } catch (error) {
      problems.push(`${hullName}: its decals could not be read (${error.message})`);
    }
    const { sets: parts, ambiguous } = partSets(packed.partKeys, readAreas(hull));
    if (parts.length !== shown().parts.length)
      problems.push(
        `${hullName}: the skin lists ${parts.length} parts, the hull has ${shown().parts.length}`
      );
    if (ambiguous)
      problems.push(`${hullName}: an area pair shares a normal map and differs in albedo`);
    if (parts.some((set) => set === null)) {
      problems.push(`${hullName}: a part has no albedo, so it stays unskinned`);
    }
    found.parts = parts;
    const blocked = blockedByType([...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])]);
    if (Object.keys(blocked.masks).length > 0) found.blocked = blocked.masks;
    if (blocked.mixed.length > 0)
      problems.push(
        `${hullName}: areas of type ${blocked.mixed.join(', ')} block different SKIN materials, so that type blocks none`
      );
    try {
      const looks = hullLooks(hull, file, shown);
      if (looks) found.looks = looks;
    } catch (error) {
      problems.push(`${hullName}: its area shaders could not be read (${error.message})`);
    }
    try {
      const runs = hullAreaRuns(hull, file, shown, (area) => area.areaType ?? 0);
      if (runs) found.areas = runs;
    } catch (error) {
      problems.push(`${hullName}: its areas could not be read (${error.message})`);
    }
    try {
      const { sets, idOf } = finishesOf(hullAreasOf(hull), await defaults());
      const runs = hullAreaRuns(hull, file, shown, idOf);
      if (runs) found.finishes = { sets, runs };
    } catch (error) {
      problems.push(`${hullName}: its sails and plating detail could not be read (${error.message})`);
    }
    try {
      const sets = readChildSets(hull);
      if (sets.length > 0) {
        found.effects = {
          sets,
          controllers: readControllers(hull),
          locatorSets: readLocatorSets(hull),
          radius: hull.boundingSphere?.[3] ?? 0,
          centre,
          size,
        };
        found.smart = {
          sets,
          controllers: readControllers(hull),
          locatorSets: readLocatorSets(hull),
          centre,
          size,
        };
      }
    } catch (error) {
      problems.push(`${hullName}: its effects could not be read (${error.message})`);
    }
    if (!pointLightsOff.includes(hullName)) {
      try {
        found.pointLights = {
          planes: await planeLightSets(hull, problems, hullName),
          sets: readChildSets(hull),
          haze: hazeOf(),
          lamps: readLightSets(hull),
          sprites: hull.sof6 === true ? readSpriteSets(hull) : [],
          spots: hull.sof6 === true ? readSpotlightSets(hull) : [],
          controllers: readControllers(hull),
          centre,
          size,
        };
      } catch (error) {
        problems.push(`${hullName}: its point lights could not be read (${error.message})`);
      }
    }
    const ownBones = lightBones(lamps);
    let lampParts = {};
    let moves = null;
    let partOf;
    let siegePartOf;
    let idleStates;
    try {
      const played = await playedLoops(readControllers(hull));
      for (const path of played.missing)
        problems.push(`${hullName}: its controller ${path} is not among the client's files`);
      const spins = readSpins({
        file,
        hull,
        played,
        mesh,
        shown,
        attached: coneBones(readSpotlightSets(hull)),
        lights: ownBones,
        otherLights: otherLampBones(lamps),
        planes: planeBones(readPlaneSets(hull)),
        engines: found.engines,
      });
      partOf = spins.partOf;
      found.held = spins.held;
      idleStates = spins.states;
      found.boneStates = spins.flownStates ?? spins.states;
      if (spins.boneParts?.some((part) => part > 0)) found.boneParts = spins.boneParts;
      if (spins.entry) found.spins = spins.entry;
      moves = spins.moves.entry;
      lampParts = (moves ? spins.moves : spins).lampParts ?? {};
      if (moves) found.moves = moves;
      if (moves && spins.moves.stances) found.stanceRows = spins.moves.stances;
      if (moves && spins.moves.warp) found.warpRows = spins.moves.warp;
      if (spins.siege?.entry) {
        found.siegeRows = spins.siege.entry;
        siegePartOf = spins.siege.partOf;
      }
      if (spins.siege?.problem)
        problems.push(`${hullName}: its siege pose is left out (${spins.siege.problem})`);
      for (const note of spins.siege?.notes ?? []) problems.push(`${hullName}: siege: ${note}`);
      if (spins.moves.looped > 0) found.looped = true;
      if (spins.refused && !spins.moves.entry) found.otherwiseMoving = true;
      if (spins.problem)
        problems.push(`${hullName}: its turning parts stay still (${spins.problem})`);
      const unmoved = spins.moves.problem ?? spins.moves.refused;
      if (unmoved)
        problems.push(`${hullName}: its idle pose and moving parts stay as bound (${unmoved})`);
      for (const note of spins.moves.notes) problems.push(`${hullName}: ${note}`);
    } catch (error) {
      problems.push(`${hullName}: its turning parts could not be read (${error.message})`);
    }
    try {
      if ((hull.additiveAreas ?? []).length > 0) {
        const detailed = detailedMesh(file().get('Meshes'));
        const drawn = hullEffects({
          areas: hull.additiveAreas,
          groups: groupsOf(detailed),
          indices: indicesOf(detailed),
          vertices: detailed
            .get('PrimaryVertexData')
            .get('Vertices')
            .map((vertex) => ({
              position: vertex.get('Position'),
              normal: vertex.get('Normal') ?? unpackNormal(vertex.get('Tangent')),
              uv: vertex.get('TextureCoordinates0'),
              binding: vertex.get('BoneIndices')?.[0],
            })),
          boneParts: found.boneParts,
          radius: hull.boundingSphere[3],
        });
        for (const what of drawn.skipped)
          problems.push(`${hullName}: a hull area is not drawn (${what})`);
        if (drawn.layers.length > 0)
          found.hullFx = { layers: drawn.layers, meshes: drawn.meshes, centre, size };
      }
    } catch (error) {
      problems.push(`${hullName}: its additive areas could not be read (${error.message})`);
    }
    let planeSets = [];
    try {
      planeSets = readPlaneSets(hull);
      const picked = pickPlanes(
        planeSets,
        centre,
        size,
        hull.sof6 === true,
        idleStates,
        found.boneParts
      );
      if (picked.sets.length > 0) found.planes = picked;
      if (picked.unreadable > 0)
        problems.push(`${hullName}: ${picked.unreadable} plane sets/items could not be read`);
      if (picked.unmapped > 0)
        problems.push(
          `${hullName}: ${picked.unmapped} plane sets name no texture, so are not drawn`
        );
    } catch (error) {
      problems.push(`${hullName}: its plane sets could not be read (${error.message})`);
    }
    let hazeSets = [];
    try {
      hazeSets = hazeOf();
      const picked = pickHaze(
        hazeSets,
        centre,
        size,
        hull.sof6 === true,
        idleStates,
        found.boneParts
      );
      if (picked.items.length > 0) found.haze = picked;
      if (picked.unreadable > 0)
        problems.push(`${hullName}: ${picked.unreadable} haze sets/items could not be read`);
      if (picked.halfSpherical > 0)
        problems.push(
          `${hullName}: ${picked.halfSpherical} half spherical haze sets are not drawn`
        );
    } catch (error) {
      problems.push(`${hullName}: its haze sets could not be read (${error.message})`);
    }
    found.lookLights = {
      haze: hazeSets,
      lamps,
      lampParts,
      planes: planeSets,
      spots: found.spotlights?.sets ?? [],
      decals: glowDecalsOff.includes(hullName) ? [] : (found.decals?.sets ?? []),
      centre,
      size,
      seenFrom: DISTANCE * hull.boundingSphere[3],
      sof6: hull.sof6 === true,
      states: idleStates,
      parts: found.boneParts,
    };
    const joints = turretJoints(hull, file);
    const mounts = turretMounts(hull.locatorTurrets, partOf, joints);
    if (found.siegeRows && mounts)
      found.siegeRows.mounts = turretMounts(hull.locatorTurrets, siegePartOf, joints);
    if (mounts)
      found.turrets = await savedFile('turrets', hullName, JSON.stringify(mounts), 'json');
    try {
      const whole = shown();
      const drawn = moves ? whole : dropFloatingPieces(whole);
      found.occlusion = await cachedShading(
        join(cacheDir, 'shaded'),
        { ...drawn, vertexData: restPlaced(moves, whole.vertexData) },
        whole.step
      );
    } catch (error) {
      problems.push(`${hullName}: its recesses could not be shaded (${error.message})`);
    }
  } catch (error) {
    problems.push(`${hullName}: ${error.message}`);
  }
  return found;
}

parentPort.on('message', async (hullName) => parentPort.postMessage(await readHull(hullName)));
