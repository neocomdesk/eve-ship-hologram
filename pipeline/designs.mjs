import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { designComponents, designSlots, designTypes } from './lib/hologramDesigns.mjs';

export async function planDesigns({ tables, types, exists, readSurface, problems }) {
  const components = designComponents([...tables.designComponents.values()]);
  problems.push(...components.problems);
  const slots = designSlots([...tables.designSlots.values()]);
  const materials = {};
  for (const [id, name] of components.materials) {
    if (exists(`res:/dx9/model/spaceobjectfactory/materials/${name}.black`))
      materials[id] = await readSurface(name);
    else problems.push(`SKINR component ${id}: no material ${name}, so designs go without it`);
  }
  return {
    materials,
    slots,
    patterns: components.patterns,
    masks: [...new Set([...components.patterns.values()].map(({ mask }) => mask))],
    types: designTypes({
      built: Object.keys(types).map(Number),
      types: tables.types,
      slots,
      configurations: [...tables.designLimits.values()],
    }),
  };
}

export async function writeDesigns({ plan, maskFiles, out }) {
  const { materials, slots, types } = plan;
  const patterns = Object.fromEntries(
    [...plan.patterns].flatMap(([id, { mask, modes }]) =>
      maskFiles.has(mask) ? [[id, { mask: maskFiles.get(mask), modes }]] : []
    )
  );
  const text = JSON.stringify({ types, slots, materials, patterns });
  const name = `designs.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
  await mkdir(join(out, 'paints'), { recursive: true });
  await writeFile(join(out, 'paints', `${name}.json`), text);
  return name;
}
