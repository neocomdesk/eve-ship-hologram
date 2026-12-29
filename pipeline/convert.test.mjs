import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const CONVERT = fileURLToPath(new URL('./convert.py', import.meta.url));
const PACKAGES = ['texture2ddecoder', 'pillow', 'numpy'].flatMap((name) => ['--with', name]);
const FIRST_RUN_MS = 120_000;

const uv = (args) =>
  spawnSync('uv', ['run', '--quiet', ...PACKAGES, ...args], { encoding: 'utf8' });

let dir;
const at = (...parts) => join(dir, ...parts);

function convert(entries, { script = CONVERT, out = 'out' } = {}) {
  const pairs = ['sets', 'decals', 'planes', 'effects', 'occlusion'].flatMap((kind) => {
    const manifest = at(`${kind}.json`);
    writeFileSync(manifest, JSON.stringify(kind === 'occlusion' ? entries : []));
    return [manifest, at(out, kind)];
  });
  const run = uv([script, at('cache'), '2', ...pairs]);
  expect(run.status, run.stderr).toBe(0);
  return run;
}

function entry(name, pixels, wide = 2) {
  const file = at(`${name}.bin`);
  writeFileSync(file, Uint8Array.from(pixels));
  return { name, file, wide, high: pixels.length / wide };
}

const made = (name, out = 'out') => readFileSync(at(out, 'occlusion', `${name}.webp`));

beforeAll(() => {
  uv(['python', '-c', '']);
}, FIRST_RUN_MS);
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'convert-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('convert.py', () => {
  it('copies a texture it has already converted instead of converting it again', () => {
    expect(convert([entry('hull', [0, 80, 160, 240])]).stdout).toContain('1 converted, 0 already');
    const again = convert([entry('hull', [0, 80, 160, 240])], { out: 'second' });
    expect(again.stdout).toContain('0 converted, 1 already');
    expect(made('hull', 'second')).toEqual(made('hull'));
  });

  it('goes by the input bytes and settings, not by the name', () => {
    convert([entry('hull', [0, 80, 160, 240])]);
    expect(convert([entry('other', [0, 80, 160, 240])]).stdout).toContain('1 already');
    expect(existsSync(at('out', 'occlusion', 'other.webp'))).toBe(true);
    expect(convert([entry('hull', [0, 80, 160, 241])]).stdout).toContain('1 converted');
    expect(convert([entry('hull', [0, 80, 160, 240], 4)]).stdout).toContain('1 converted');
  });

  it('converts again when the converter changes', () => {
    mkdirSync(at('changed'));
    const script = at('changed', 'convert.py');
    copyFileSync(CONVERT, script);
    convert([entry('hull', [0, 80, 160, 240])], { script });
    appendFileSync(script, '\n');
    expect(convert([entry('hull', [0, 80, 160, 240])], { script }).stdout).toContain('1 converted');
  });

  it('keeps nothing of a texture that failed, so the next run tries it again', () => {
    const broken = { ...entry('hull', [0, 80, 160, 240]), wide: 3 };
    expect(convert([broken]).stderr).toContain('occlusion hull:');
    expect(readdirSync(at('cache'))).toEqual([]);
    expect(convert([broken]).stderr).toContain('occlusion hull:');
  });
});

describe('effect textures', () => {
  const bgra = (name, pixel, over) => {
    const data = Buffer.alloc(128 + 4);
    data.write('DDS ', 0);
    data.writeUInt32LE(1, 12);
    data.writeUInt32LE(1, 16);
    [32, 0x41, 0, 32, 0xff0000, 0xff00, 0xff, 0xff000000].forEach((value, i) =>
      data.writeUInt32LE(value >>> 0, 76 + i * 4)
    );
    data.set(pixel, 128);
    writeFileSync(at(`${name}.dds`), data);
    return { name, file: at(`${name}.dds`), ...over };
  };

  it('keeps the alpha a transparent layer blends by, and only when asked', () => {
    const entries = [bgra('plain', [1, 2, 3, 0]), bgra('blended', [1, 2, 3, 40], { alpha: true })];
    const pairs = ['sets', 'decals', 'planes', 'effects', 'occlusion'].flatMap((kind) => {
      writeFileSync(at(`${kind}.json`), JSON.stringify(kind === 'effects' ? entries : []));
      return [at(`${kind}.json`), at('out', kind)];
    });
    expect(uv([CONVERT, at('cache'), '1', ...pairs]).status).toBe(0);
    const read = uv([
      'python',
      '-c',
      'import sys; from PIL import Image; [print(Image.open(p).mode, *Image.open(p).getpixel((0, 0))) for p in sys.argv[1:]]',
      at('out', 'effects', 'plain.webp'),
      at('out', 'effects', 'blended.webp'),
    ]);
    expect(read.stdout.trim().split('\n')).toEqual(['RGB 3 2 1', 'RGBA 3 2 1 40']);
  });
});

describe('decal_grid', () => {
  const size = (count) => {
    const code = [
      'import sys, numpy as np',
      `sys.path.insert(0, ${JSON.stringify(dirname(CONVERT))})`,
      'import convert',
      `cells = [np.full((2, 4, 4), i, np.uint8) for i in range(${count})]`,
      'grid = convert.decal_grid(cells)',
      'print(grid.shape[0], grid.shape[1], grid[0, -1, 0], grid[-1, -1, 0])',
    ].join('\n');
    const run = uv(['python', '-c', code]);
    expect(run.status, run.stderr).toBe(0);
    return run.stdout.trim().split(' ').map(Number);
  };

  it('keeps up to a column of decals in one, and pads the last of several', () => {
    expect(size(3)).toEqual([6, 4, 0, 2]);
    expect(size(18)).toEqual([32, 8, 16, 0]);
  });
});

describe('decal_surface_cell', () => {
  it('keeps the normal map red and green and the roughness map red, flat and as glossy as paint without them', () => {
    const code = [
      'import sys, numpy as np',
      `sys.path.insert(0, ${JSON.stringify(dirname(CONVERT))})`,
      'import convert',
      'from PIL import Image',
      `normal, rough = ${JSON.stringify(dir)} + '/n.png', ${JSON.stringify(dir)} + '/r.png'`,
      "Image.new('RGB', (4, 4), (10, 20, 30)).save(normal)",
      "Image.new('RGB', (4, 4), (200, 0, 0)).save(rough)",
      "print(*convert.decal_surface_cell({'normal': normal, 'roughness': rough}, (2, 2))[0, 0])",
      "print(*convert.decal_surface_cell({'normal': None}, (2, 2))[1, 1])",
    ].join('\n');
    const run = uv(['python', '-c', code]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout.trim().split('\n')).toEqual(['10 20 200', '128 128 102']);
  });
});
