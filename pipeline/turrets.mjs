import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { detailedMesh, groupsOf } from './boosters.mjs';
import { readMesh } from './mesh.mjs';
import { packHull } from './lib/hologramHull.mjs';
import { textureSetOf } from './lib/hologramSkins.mjs';
import { parseTurretSet, turretModelName } from './lib/hologramTurrets.mjs';

export async function readTurretModels({ files, open, exists, readGr2, out }) {
  const built = new Map();
  const problems = [];
  await mkdir(join(out, 'turrets'), { recursive: true });
  for (const graphic of new Set(files.values())) {
    const black = graphic.replace(/\.red$/, '.black');
    try {
      if (!exists(black)) throw new Error('not among the client files');
      const turret = parseTurretSet(await open(black));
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
      built.set(graphic, { mesh: `${name}.${hash}`, set, clip: turret.clip, locator: turret.locator });
    } catch (error) {
      problems.push(`turret ${graphic}: ${error.message}, so it is not drawn`);
    }
  }
  return { built, problems };
}
