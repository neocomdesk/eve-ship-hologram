import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { threadId } from 'node:worker_threads';
import { vertexOcclusion } from './hologramOcclusion.mjs';

// the shading and everything it imports: a change to any of them, or to the maths of the engine, shades again
const SHADING_SOURCES = ['hologramOcclusion.mjs', 'hologramSpins.mjs', 'hologramSkins.mjs'];
const signature = Promise.all(
  SHADING_SOURCES.map((name) => readFile(new URL(name, import.meta.url)))
).then((sources) => {
  const hash = createHash('sha256').update(process.version);
  for (const source of sources) hash.update(source);
  return hash.digest();
});

export async function cachedShading(dir, hull, bias, shade = vertexOcclusion) {
  const { vertexData, indices, vertices } = hull;
  const hash = createHash('sha256')
    .update(await signature)
    .update(JSON.stringify([bias, vertices, vertexData.length, indices.length]));
  for (const array of [vertexData, indices])
    hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
  const file = join(dir, hash.digest('hex'));
  const kept = await readFile(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (kept?.length === vertices) return new Uint8Array(kept);
  const open = shade(hull, bias);
  await mkdir(dir, { recursive: true });
  const part = `${file}.${process.pid}-${threadId}.part`;
  await writeFile(part, open);
  await rename(part, file);
  return open;
}
