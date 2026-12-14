import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { detailedMesh, groupsOf } from './boosters.mjs';
import { readMesh } from './mesh.mjs';
import { packHull } from './lib/hologramHull.mjs';
import { textureSetOf } from './lib/hologramSkins.mjs';

export async function readOpaqueModels({ models, open, readGr2, out }) {
  const built = new Map();
  const problems = [];
  await mkdir(join(out, 'turrets'), { recursive: true });
  for (const [key, { mesh: path, first, count, textures }] of models) {
    try {
      const set = textureSetOf(textures);
      if (!set) throw new Error('it names no albedo');
      const file = readGr2(await open(path));
      const groups = groupsOf(detailedMesh(file.get('Meshes'))).length;
      const mesh = readMesh(file, {
        boundingSphere: [0, 0, 0, 1],
        opaqueAreas: [{ index: first, count: Math.min(count, groups - first), textures }],
      });
      const { bytes } = packHull(mesh);
      const name = `opaque-${createHash('md5').update(key).digest('hex').slice(0, 6)}`;
      const hash = createHash('md5').update(bytes).digest('hex').slice(0, 8);
      await writeFile(join(out, 'turrets', `${name}.${hash}.hull`), bytes);
      built.set(key, { mesh: `${name}.${hash}`, set, clip: null });
    } catch (error) {
      problems.push(`solid mesh ${path}: ${error.message}, so it is not drawn`);
    }
  }
  return { built, problems };
}
