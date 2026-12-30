import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paintSource, patternLayers, wornColors } from './paints.ts';
import { patternUniforms } from './patterns.ts';
import { skinSource, type SkinColors, type SkinMaterial } from './skin.ts';

const material = (value: number): SkinMaterial => ({
  diffuse: [value, value, value],
  fresnel: [0, 0, 0],
  dust: [0, 0, 0],
  gloss: value,
});
const rows = [0, 0.5, 0, 0.5, 0, 0, 0.1, 0.6, 1];
const layer = { mask: 'gradient.ab12', modes: [2, 1], source: 4, targets: [0, 0, 1, 1], material: material(9) };

describe('patternLayers', () => {
  it("keeps the layers the hull places, with the hull's rows", () => {
    const file = { layers: [layer, { ...layer, source: 1, material: null }], hulls: { gb2_t1: [rows, null] } };
    expect(patternLayers(file, 'gb2_t1')).toEqual([{ ...layer, rows }]);
    expect(patternLayers(file, 'mf4_t1')).toEqual([]);
    expect(patternLayers(undefined, 'gb2_t1')).toEqual([]);
  });

  it("takes the hull's own material for a layer where the paint names one", () => {
    const file = {
      layers: [{ ...layer, material: material(0) }],
      hulls: { gb2_t1: [rows], sc1_t1: [rows] },
      hullMaterials: { sc1_t1: [material(7), null] },
    };
    expect(patternLayers(file, 'sc1_t1')[0]?.material).toEqual(material(7));
    expect(patternLayers(file, 'gb2_t1')[0]?.material).toEqual(material(0));
  });

  it('drops a malformed layer, or a pattern-sourced one with no material', () => {
    const hulls = { gb2_t1: [rows, rows] };
    expect(patternLayers({ layers: [{ ...layer, mask: 3 }, { ...layer, material: null }], hulls }, 'gb2_t1')).toEqual(
      []
    );
    expect(patternLayers({ layers: [layer], hulls: { gb2_t1: [rows.slice(1)] } }, 'gb2_t1')).toEqual([]);
  });
});

describe('wornColors', () => {
  const colors: SkinColors = {
    materials: [material(1), material(2), material(3), material(4)],
    glow: [1, 0, 0],
    areas: { 1: { materials: [material(5), material(6), material(7), material(8)], glow: [0, 1, 0] } },
  };

  it("puts the SKIN's materials in their slots on every area", () => {
    const worn = wornColors(colors, [null, material(20), null, material(40)]);
    expect(worn.materials.map((m) => m.gloss)).toEqual([1, 20, 3, 40]);
    expect(worn.areas?.[1]?.materials.map((m) => m.gloss)).toEqual([5, 20, 7, 40]);
    expect(worn.glow).toEqual([1, 0, 0]);
  });

  it("leaves a slot an area type blocks with the faction's own material, and the turrets unblocked", () => {
    const worn = wornColors(colors, [material(10), material(20), null, null], { 0: 2, 1: 1, 2: 1 });
    expect(worn.materials.map((m) => m.gloss)).toEqual([10, 20, 3, 4]);
    expect(worn.areas?.[0]?.materials.map((m) => m.gloss)).toEqual([10, 2, 3, 4]);
    expect(worn.areas?.[1]?.materials.map((m) => m.gloss)).toEqual([5, 20, 7, 8]);
    expect(worn.areas?.[2]?.materials.map((m) => m.gloss)).toEqual([1, 20, 3, 4]);
    expect(worn.areas?.[2]?.glow).toEqual([1, 0, 0]);
  });

  it('keeps the colours as they are without materials', () => {
    expect(wornColors(colors, null)).toBe(colors);
  });
});

describe('patternUniforms', () => {
  it('packs two layers, an absent one targeting nothing', () => {
    const sent = patternUniforms([{ ...layer, modes: [2, 1], rows } as never]);
    expect(sent.rows).toEqual([...rows.slice(0, 8), 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sent.mirror).toEqual([1, 0]);
    expect(sent.border).toEqual([1, 0, 0, 0]);
    expect(sent.targets).toEqual([0, 0, 1, 1, 0, 0, 0, 0]);
    expect(sent.source).toEqual([4, 0]);
    expect(sent.gloss).toEqual([9, 0]);
  });

  it('names the blend of two layers, and none for a layer on its own', () => {
    const two = [{ ...layer, rows }, { ...layer, rows }] as never[];
    const modes = ['normal', 'subtract', 'exclusion', 'nested', 'nested_inverted'] as const;
    expect(modes.map((mode) => patternUniforms(two, mode).blend)).toEqual([0, 1, 2, 3, 4]);
    expect(patternUniforms(two.slice(1), 'subtract').blend).toBe(0);
  });
});

const BASE = 'https://ships.example/v3/';
const fetchMock = vi.fn();
const json = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => body,
});

describe('paintSource', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  const serve = (files: Record<string, unknown>) =>
    fetchMock.mockImplementation(async (url: string) => {
      const body = files[url.slice(BASE.length)];
      return body === undefined ? { ok: false, status: 404 } : json(body);
    });

  it("lists a type's SKINs and reads one for the type's hull and faction", async () => {
    serve({
      'skins.json': { types: { 641: ['gb2_t1', 'gallentebase'] }, hulls: {}, factions: {}, paints: 'index.1' },
      'paints/index.1.json': { types: { 641: [[5, 'Quafe', 3]] }, files: { 3: '3.ab' } },
      'paints/3.ab.json': {
        colors: { glow: [1, 1, 1], materials: [] },
        parts: { gb2_t1__gallentebase: ['set-quafe.1'] },
        pattern: { layers: [layer], hulls: { gb2_t1: [rows] } },
        looks: { gb2_t1__gallentebase: { decals: null }, gb2_t1__other: { decals: 'x' } },
      },
    });
    const paints = paintSource(skinSource(BASE));
    expect(await paints.choices(641)).toEqual([{ skinId: 5, name: 'Quafe', materialSetId: 3 }]);
    expect(await paints.choices(587)).toEqual([]);
    const signal = new AbortController().signal;
    expect(await paints.paint(641, 3, signal)).toEqual({
      colors: { glow: [1, 1, 1], materials: [] },
      materials: null,
      parts: ['set-quafe.1'],
      normals: {},
      surfaces: {},
      pattern: [{ ...layer, rows }],
      look: { decals: null },
    });
    expect(await paints.paint(641, 99, signal)).toBeNull();
  });

  it('has no SKINs for a build from before them', async () => {
    serve({ 'skins.json': { types: {}, hulls: {}, factions: {} } });
    const paints = paintSource(skinSource(BASE));
    expect(await paints.choices(641)).toEqual([]);
    expect(await paints.paint(641, 3, new AbortController().signal)).toBeNull();
  });
});

describe('loadSkin with a SKIN', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (blob: { url: string }) => ({ url: blob.url, close() {} }))
    );
  });

  it("draws the SKIN's sets, materials and pattern, and keeps the type's own faction for the rest", async () => {
    const { loadSkin } = await import('./skin.ts');
    fetchMock.mockImplementation(async (url: string) => {
      const path = url.slice(BASE.length);
      if (path === 'skins.json')
        return json({
          types: { 641: ['gb2_t1', 'gallentebase'] },
          hulls: { gb2_t1: ['plain.1'] },
          factions: { gallentebase: { glow: [0, 0, 1], materials: [1, 2, 3, 4].map(material) } },
        });
      return { ok: true, status: 200, blob: async () => ({ url: path }) };
    });
    const skin = await loadSkin(skinSource(BASE), 641, 1, new AbortController().signal, true, {
      colors: null,
      materials: [material(10), null, null, null],
      parts: ['quafe.2'],
      normals: { 'quafe.2': 'quafe.3.n' },
      surfaces: {},
      pattern: [{ ...layer, rows } as never],
      look: null,
    });
    expect(skin?.sets).toEqual([{ url: 'sets/quafe.2.webp', close: expect.any(Function) }]);
    expect(skin?.normals).toEqual([{ url: 'sets/quafe.3.n.webp', close: expect.any(Function) }]);
    expect(skin?.colors.materials.map((m) => m.gloss)).toEqual([10, 2, 3, 4]);
    expect(skin?.colors.glow).toEqual([0, 0, 1]);
    expect(skin?.pattern.map((shown) => shown.mask)).toEqual([
      { url: 'planes/gradient.ab12.webp', close: expect.any(Function) },
    ]);
  });

  it('counts the mask a design has lost, and leaves out the pattern after it', async () => {
    const { loadSkin } = await import('./skin.ts');
    fetchMock.mockImplementation(async (url: string) => {
      const path = url.slice(BASE.length);
      if (path === 'skins.json')
        return json({
          types: { 641: ['gb2_t1', 'gallentebase'] },
          hulls: { gb2_t1: ['plain.1'] },
          factions: { gallentebase: { glow: [0, 0, 1], materials: [1, 2, 3, 4].map(material) } },
        });
      return { ok: !path.includes('lost'), status: 200, blob: async () => ({ url: path }) };
    });
    const skin = await loadSkin(skinSource(BASE), 641, 1, new AbortController().signal, true, {
      colors: null,
      materials: null,
      parts: null,
      normals: {},
      surfaces: {},
      pattern: [{ ...layer, mask: 'lost', rows } as never, { ...layer, rows } as never],
      look: null,
      design: { blend: 'nested', dark: 0, missing: [] },
    });
    expect(skin?.pattern).toEqual([]);
    expect(skin?.design?.missing).toEqual(['mask-unavailable']);
  });

  it("wears the SKIN faction's own decals, tints and lights where its look names them, and the type's where not", async () => {
    const { loadSkin } = await import('./skin.ts');
    fetchMock.mockImplementation(async (url: string) => {
      const path = url.slice(BASE.length);
      if (path === 'skins.json')
        return json({
          types: { 641: ['gb2_t1', 'gallentebase'] },
          hulls: { gb2_t1: ['plain.1'] },
          factions: { gallentebase: { glow: [0, 0, 1], materials: [1, 2, 3, 4].map(material) } },
          decals: { gb2_t1__gallentebase: { file: 'federation.1', items: [{ rows: [], axis: [] }] } },
          planeTints: { gb2_t1__gallentebase: [[0, 0, 1]] },
          glowTints: { gb2_t1__gallentebase: [[0, 1, 0]] },
          pointLights: { gb2_t1: { gallentebase: 'federation lights' } },
          spotLights: { gb2_t1: { gallentebase: 'federation spots' } },
        });
      return { ok: true, status: 200, blob: async () => ({ url: path }) };
    });
    const skin = await loadSkin(skinSource(BASE), 641, 1, new AbortController().signal, true, {
      colors: null,
      materials: null,
      parts: null,
      normals: {},
      surfaces: {},
      pattern: [],
      look: {
        decals: { file: 'quafe.1', items: [{ rows: [], axis: [] }] },
        planeTints: [[1, 0, 0]],
        pointLights: 'quafe lights',
        spotLights: null,
      },
    });
    expect(skin?.decals?.atlas).toEqual({ url: 'decals/quafe.1.webp', close: expect.any(Function) });
    expect(skin?.planeTints).toEqual([[1, 0, 0]]);
    expect(skin?.glowTints).toEqual([[0, 1, 0]]);
    expect(skin?.pointLights).toBe('quafe lights');
    expect(skin?.spotLights).toBeUndefined();
  });
});
