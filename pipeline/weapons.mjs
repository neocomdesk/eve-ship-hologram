import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { detailedMesh } from './boosters.mjs';
import { ALPHA_MAP } from './lib/hologramEffectLayers.mjs';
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

export async function readWeapon({ bytes, open, exists, file, mesh, shown }) {
  const set = parseWeaponSet(bytes);
  if (!set) return null;
  if (!exists(set.effect)) throw new Error('its firing effect is not among the client files');
  const look = firingLook(parseFiringEffect(await open(set.effect)));
  if (!look) throw new Error('its firing effect is not one the viewer draws');
  const maps = await Promise.all(look.maps.map(async (map) => floatRow(await open(map.replace(ALPHA_MAP, ''))) ?? map));
  const { effect, ...rest } = set;
  return { ...rest, look: { ...look, maps }, rig: readRig({ file, mesh, shown }) };
}

export const weaponTextures = (weapons) => [
  ...new Set([...weapons.values()].flatMap(({ look }) => look.maps.filter((map) => typeof map === 'string'))),
];

export async function writeWeapons({ weapons, models, files, out }) {
  const problems = [];
  for (const [graphic, weapon] of weapons) {
    const model = models.get(graphic);
    const maps = weapon.look.maps.map((map) => (typeof map === 'string' ? files.get(map) : map));
    if (!model || maps.some((map) => map === undefined)) {
      problems.push(`turret ${graphic}: a firing texture could not be converted, so it cannot fire`);
      continue;
    }
    const text = JSON.stringify({ ...weapon, look: { ...weapon.look, maps } });
    const hash = createHash('md5').update(text).digest('hex').slice(0, 8);
    const name = `${model.mesh.replace(/\.[^.]+$/, '')}-weapon.${hash}`;
    await writeFile(join(out, 'turrets', `${name}.json`), text);
    model.weapon = name;
  }
  return problems;
}
