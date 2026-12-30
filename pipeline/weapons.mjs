import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { detailedMesh } from './boosters.mjs';
import { rowLevels } from './lib/hologramAverageColor.mjs';
import { beamEntry, beamLayers, brightened, gated, parseBeam, thirdMaps } from './lib/hologramBeams.mjs';
import { effectMeshes, effectTextures } from './lib/hologramEffectEntry.mjs';
import { ALPHA_MAP } from './lib/hologramEffectLayers.mjs';
import { floatPeak } from './lib/hologramFloatTexture.mjs';
import { missileLook, parseMissile } from './lib/hologramMissiles.mjs';
import { parseSparks, sparkTextures, writtenSparks } from './lib/hologramSparks.mjs';
import { skeletonPoses, vertexBones } from './lib/hologramSpins.mjs';
import {
  firingLook,
  floatRow,
  parseFiringEffect,
  parseWeaponSet,
  weaponRig,
} from './lib/hologramWeapons.mjs';
import { readBones, readLoop } from './spins.mjs';

const FIRE_CLIP = /^Fire(\d\d)?$/;

export function readRig({ file, mesh, shown }) {
  const detailed = detailedMesh(file.get('Meshes'));
  const bones = readBones(file);
  const animations = file.get('Animations') ?? [];
  const numbered = animations
    .map((animation) => animation.get('Name'))
    .filter((name) => FIRE_CLIP.test(name))
    .sort();
  const active = readLoop(animations, 'Active');
  if (!active || numbered.length === 0) throw new Error('it has no firing clip');
  const vertexBindings = detailed
    .get('PrimaryVertexData')
    .get('Vertices')
    .map((vertex) => vertex.get('BoneIndices')[0]);
  const source = mesh.vertices.map((vertex, i) => ({ ...vertex, bone: vertexBindings[i] }));
  const found = vertexBones(source, shown);
  if (found.missing > 0) throw new Error(`${found.missing} vertices without a bone`);
  return weaponRig({
    bones,
    bindings: detailed.get('BoneBindings').map((binding) => binding.get('BoneName')),
    vertices: found.bones,
    posesOf: (base) => skeletonPoses({ bones, base, sized: true }),
    active,
    fires: numbered.map((name) => readLoop(animations, name)),
  });
}

const ARC = '_stretch_01a.black';

export async function readBeam(draws, open, readMesh) {
  if (!draws || beamLayers(draws).layers.length === 0) return null;
  const meshes = new Map();
  for (const mesh of effectMeshes([beamLayers(draws)])) meshes.set(mesh, await readMesh(mesh));
  const peaks = new Map();
  for (const map of effectTextures([beamLayers(draws)]))
    peaks.set(map, floatPeak(await open(map.replace(ALPHA_MAP, ''))));
  const levels = new Map();
  for (const map of thirdMaps(draws)) levels.set(map, rowLevels(await open(map)));
  return { draws: brightened(gated(draws, levels), peaks), meshes };
}

function readSparks(firing, arcs) {
  try {
    return parseSparks(firing, arcs);
  } catch (error) {
    return { sparks: [], skipped: [`none, since ${error.message}`] };
  }
}

export async function readWeapon({ bytes, open, exists, file, mesh, shown, readMesh, missile }) {
  const set = parseWeaponSet(bytes);
  if (!set) return null;
  if (!exists(set.effect)) throw new Error('its firing effect is not among the client files');
  const firing = await open(set.effect);
  const arc = set.effect.replace(/\.black$/, ARC);
  const arcs = exists(arc) ? [await open(arc)] : [];
  const weapon = await readFiring({ set, firing, arcs, open, file, mesh, shown, readMesh, missile });
  return { ...weapon, ...readSparks(firing, arcs) };
}

async function readFiring({ set, firing, arcs, open, file, mesh, shown, readMesh, missile }) {
  const { effect, ...rest } = set;
  if (missile)
    return {
      ...rest,
      look: missileLook(parseMissile(await open(missile.file)), parseFiringEffect(firing), missile.speed),
      rig: readRig({ file, mesh, shown }),
    };
  const look = firingLook(parseFiringEffect(firing));
  if (!look) {
    const beam = await readBeam(parseBeam(firing, arcs), open, readMesh);
    if (!beam) throw new Error('its firing effect is not one the viewer draws');
    return { ...rest, beam, rig: readRig({ file, mesh, shown }) };
  }
  const maps = await Promise.all(look.maps.map(async (map) => floatRow(await open(map.replace(ALPHA_MAP, ''))) ?? map));
  return { ...rest, look: { ...look, maps }, rig: readRig({ file, mesh, shown }) };
}

export const weaponTextures = (weapons) => [
  ...new Set(
    [...weapons.values()].flatMap(({ look, beam, sparks = [] }) => [
      ...(beam
        ? effectTextures([beamLayers(beam.draws)])
        : look.maps.filter((map) => typeof map === 'string')),
      ...sparkTextures(sparks),
    ])
  ),
];

const withSparks = (look, sparks) => (sparks.length > 0 ? { ...look, sparks } : look);

function writtenWeapon({ beam, sparks: read = [], skipped: _, ...weapon }, files) {
  const sparks = writtenSparks(read, files);
  if (beam) {
    const look = { kind: 'beam', loops: true, ...beamEntry(beam.draws, beam.meshes, files) };
    return { ...weapon, look: withSparks(look, sparks) };
  }
  const maps = weapon.look.maps.map((map) => (typeof map === 'string' ? files.get(map) : map));
  if (maps.includes(undefined)) throw new Error('a firing texture could not be converted');
  return { ...weapon, look: withSparks({ ...weapon.look, maps }, sparks) };
}

export async function writeWeapons({ weapons, models, files, out }) {
  const problems = [];
  for (const [graphic, weapon] of weapons) {
    const model = models.get(graphic);
    if (!model) continue;
    for (const why of weapon.skipped ?? [])
      problems.push(`turret ${graphic}: firing particles left out, ${why}`);
    let text;
    try {
      text = JSON.stringify(writtenWeapon(weapon, files));
    } catch (error) {
      problems.push(`turret ${graphic}: ${error.message}, so it cannot fire`);
      continue;
    }
    const hash = createHash('md5').update(text).digest('hex').slice(0, 8);
    const name = `${model.mesh.replace(/\.[^.]+$/, '')}-weapon.${hash}`;
    await writeFile(join(out, 'turrets', `${name}.json`), text);
    model.weapon = name;
  }
  return problems;
}
