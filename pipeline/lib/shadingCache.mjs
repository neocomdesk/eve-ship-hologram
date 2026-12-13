import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { vertexOcclusion } from './hologramOcclusion.mjs';
import { writeAtomic } from './writeAtomic.mjs';

export const SHADING_SOURCES = ['hologramOcclusion.mjs', 'hologramVectors.mjs'];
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
    if (error.code !== 'ENOENT') console.warn(`shading cache not read: ${error.message}`);
  });
  if (kept?.length === vertices) return new Uint8Array(kept);
  const open = shade(hull, bias);
  try {
    await mkdir(dir, { recursive: true });
    await writeAtomic(file, open);
  } catch (error) {
    console.warn(`shading not kept: ${error.message}`);
  }
  return open;
}
