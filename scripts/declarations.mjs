import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const DIST = 'dist';

for (const name of await readdir(DIST)) {
  if (!name.endsWith('.d.ts')) continue;
  const file = join(DIST, name);
  const text = await readFile(file, 'utf8');
  await writeFile(file, text.replace(/(from '\.\/[A-Za-z]+)\.ts'/g, "$1.js'"));
}
