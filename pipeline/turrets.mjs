import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { detailedMesh, groupsOf } from './boosters.mjs';
import { readMesh } from './mesh.mjs';
import { packHull } from './lib/hologramHull.mjs';
import { textureSetOf } from './lib/hologramSkins.mjs';
import { parseTurretSet, TURRET_CLIPS, turretModelName } from './lib/hologramTurrets.mjs';
import { readSpins } from './spins.mjs';
import { readWeapon } from './weapons.mjs';
import { unpackHull } from '../src/hull.ts';
import { MAX_TURRET_BONES } from '../src/pose.ts';

const PLAYED = { base: 'Active', layer: null, stance: false, warp: true };

function shownHull(bytes) {
  const zipped = gunzipSync(bytes);
  return unpackHull(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength));
}

export function turretPose({ file, mesh, shown }) {
  const { moves } = readSpins({
    file: () => file,
    hull: { isSkinned: true },
    played: PLAYED,
    mesh,
    shown: () => shown,
    warpClips: TURRET_CLIPS,
  });
  if (!moves.entry) return { problem: moves.problem ?? moves.refused };
  if (moves.entry.bones.length > MAX_TURRET_BONES)
    return { problem: `${moves.entry.bones.length} moving bones, more than ${MAX_TURRET_BONES}` };
  return { pose: { moves: moves.entry, ...(moves.warp ? { warp: moves.warp } : {}) } };
}

export async function readTurretModels({ files, armed = new Set(), missiles = new Map(), open, exists, readGr2, readMesh: readEffectMesh, out }) {
  const built = new Map();
  const weapons = new Map();
  const problems = [];
  await mkdir(join(out, 'turrets'), { recursive: true });
  for (const graphic of new Set(files.values())) {
    const black = graphic.replace(/\.red$/, '.black');
    try {
      if (!exists(black)) throw new Error('not among the client files');
      const setBytes = await open(black);
      const turret = parseTurretSet(setBytes);
      if (!turret) throw new Error('its turret set could not be read');
      const set = textureSetOf(turret.textures);
      if (!set) throw new Error('it names no albedo');
      const file = readGr2(await open(turret.geometry));
      const groups = groupsOf(detailedMesh(file.get('Meshes'))).length;
      const mesh = readMesh(file, {
        boundingSphere: turret.boundingSphere ?? [0, 0, 0, 1],
        opaqueAreas: [{ index: 0, count: groups, textures: turret.textures }],
      });
      const { bytes } = packHull(mesh);
      const name = turretModelName(graphic);
      const hash = createHash('md5').update(bytes).digest('hex').slice(0, 8);
      await writeFile(join(out, 'turrets', `${name}.${hash}.hull`), bytes);
      const model = { mesh: `${name}.${hash}`, set, clip: turret.clip, locator: turret.locator };
      const shown = shownHull(bytes);
      const { pose, problem } = turretPose({ file, mesh, shown });
      if (pose) {
        const text = JSON.stringify(pose);
        const poseHash = createHash('md5').update(text).digest('hex').slice(0, 8);
        await writeFile(join(out, 'turrets', `${name}-pose.${poseHash}.json`), text);
        model.pose = `${name}-pose.${poseHash}`;
      } else if (problem) problems.push(`turret ${graphic}: it stays at its bind pose (${problem})`);
      built.set(graphic, model);
      if (!armed.has(graphic)) continue;
      try {
        const weapon = await readWeapon({ bytes: setBytes, open, exists, file, mesh, shown, readMesh: readEffectMesh, missile: missiles.get(graphic) });
        if (weapon) weapons.set(graphic, weapon);
      } catch (error) {
        problems.push(`turret ${graphic}: it cannot fire (${error.message})`);
      }
    } catch (error) {
      problems.push(`turret ${graphic}: ${error.message}, so it is not drawn`);
    }
  }
  return { built, weapons, problems };
}
