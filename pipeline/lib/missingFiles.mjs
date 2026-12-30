import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const FILE_NAME = /(?:\.[0-9a-f]{8}(?:\.[a-z])?|^opaque-[0-9a-f]{8})$/;

const stemOf = (file) => file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.'));

function collectNames(value, names) {
  if (typeof value === 'string') {
    if (FILE_NAME.test(value)) names.add(value);
  } else if (Array.isArray(value)) for (const item of value) collectNames(item, names);
  else if (value !== null && typeof value === 'object')
    for (const [key, item] of Object.entries(value)) {
      collectNames(key, names);
      collectNames(item, names);
    }
  return names;
}

export async function missingFiles(out) {
  const files = (await readdir(out, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => relative(out, join(entry.parentPath, entry.name)));
  const stems = new Set(files.map(stemOf));
  const missing = [];
  for (const file of files.filter((name) => name.endsWith('.json')).sort()) {
    const names = collectNames(JSON.parse(await readFile(join(out, file), 'utf8')), new Set());
    for (const name of names)
      if (!stems.has(name)) missing.push(`${file} names ${name}, which was not written`);
  }
  return missing;
}
