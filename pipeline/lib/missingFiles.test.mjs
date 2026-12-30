import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { missingFiles } from './missingFiles.mjs';

const files = [
  'hulls/af9_t1.0a1b2c3d.hull',
  'sets/af9_t1-17b479.2521004f.webp',
  'sets/af9_t1-17b479.8ffd29c3.n.webp',
];

let out;
beforeEach(async () => {
  out = await mkdtemp(join(tmpdir(), 'missing-'));
});
afterEach(() => rm(out, { recursive: true }));

const missingWith = async (documents) => {
  const written = [
    ...files.map((file) => [file, '']),
    ...Object.entries(documents).map(([file, value]) => [file, JSON.stringify(value)]),
  ];
  for (const [file, text] of written) {
    await mkdir(dirname(join(out, file)), { recursive: true });
    await writeFile(join(out, file), text);
  }
  return missingFiles(out);
};

it('finds nothing amiss when every named file is there', async () => {
  const index = {
    build: 3012345,
    hulls: { af9_t1: ['af9_t1-17b479.2521004f', null] },
    normals: { 'af9_t1-17b479.2521004f': 'af9_t1-17b479.8ffd29c3.n' },
    mesh: 'af9_t1.0a1b2c3d',
    opaqueParts: { af9_t1: { amarrnavy: 'opaque-aca2a3b9' } },
    name: 'Crucifier Navy Issue',
  };
  expect(await missingWith({ 'skins.json': index, 'turrets/opaque-aca2a3b9.json': [] })).toEqual([]);
});

it('names each missing file once for each file that wants it, as a value or as a key', async () => {
  const part = { set: 'af9_t1-17b479.2521004f', surface: 'af9_t1-17b479.42047d86.s' };
  const documents = {
    'turrets/opaque-aca2a3b9.json': [part, part],
    'skins.json': { opaqueParts: { x: 'opaque-00000000' }, looks: { 'gone.12345678': 1 } },
  };
  expect(await missingWith(documents)).toEqual([
    'skins.json names opaque-00000000, which was not written',
    'skins.json names gone.12345678, which was not written',
    'turrets/opaque-aca2a3b9.json names af9_t1-17b479.42047d86.s, which was not written',
  ]);
});
