import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { writePaints } from './paints.mjs';

let out;
beforeEach(async () => {
  out = await mkdtemp(join(tmpdir(), 'paints-'));
  await mkdir(join(out, 'sets'));
});
afterEach(() => rm(out, { recursive: true }));

const wearing = async (named) => {
  const files = { 'plain.1.n': 'same', 'worn.2.n': 'same', 'plain.1.s': 'same', 'worn.2.s': 'same' };
  for (const [file, text] of Object.entries(files))
    await writeFile(join(out, 'sets', `${file}.webp`), text);
  const index = await writePaints({
    looks: new Map(),
    out,
    plan: { choices: { 587: [[1, 'Red', 5]] }, entries: new Map([[5, { parts: { hull__race: ['worn'] } }]]) },
    shipTypes: { 587: 'hull' },
    hulls: { hull: ['plain'] },
    hashed: new Map([
      ['plain', 'plain.1'],
      ['worn', 'worn.2'],
    ]),
    maskFiles: new Map(),
    normals: { 'plain.1': 'plain.1.n', 'worn.2': 'worn.2.n' },
    surfaces: { 'plain.1': 'plain.1.s', 'worn.2': 'worn.2.s' },
    named: new Set(named),
    problems: [],
  });
  const read = async (name) => JSON.parse(await readFile(join(out, 'paints', `${name}.json`), 'utf8'));
  const paint = await read((await read(index)).files[5]);
  return { paint, left: (await readdir(join(out, 'sets'))).sort() };
};

it('shares the maps of a SKIN that equal the hull own, and drops the copies', async () => {
  const { paint, left } = await wearing([]);
  expect(paint.normals).toEqual({ 'worn.2': 'plain.1.n' });
  expect(paint.surfaces).toEqual({ 'worn.2': 'plain.1.s' });
  expect(left).toEqual(['plain.1.n.webp', 'plain.1.s.webp']);
});

it('keeps a copy that another file names, as an opaque part does', async () => {
  const { paint, left } = await wearing(['worn.2.n', 'worn.2.s']);
  expect(paint.normals).toEqual({ 'worn.2': 'plain.1.n' });
  expect(left).toEqual(['plain.1.n.webp', 'plain.1.s.webp', 'worn.2.n.webp', 'worn.2.s.webp']);
});
