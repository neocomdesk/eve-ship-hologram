import { beforeEach, describe, expect, it, vi } from 'vitest';
import { designPaint, designReport, designSource, parseDesign, type DesignFile } from './designs.ts';
import { skinSource, type SkinMaterial } from './skin.ts';

const material = (value: number): SkinMaterial => ({
  diffuse: [value, value, value],
  fresnel: [0, 0, 0],
  dust: [0, 0, 0],
  gloss: value,
});
const coat = (slot: number, id: number) => ({ id: slot, configuration: { nanocoating: { id } } });
const pattern = (slot: number, id: number, more = {}) => ({
  id: slot,
  configuration: {
    pattern: {
      id,
      configuration: {
        projection: { slot1: true, slot2: false, slot3: false, slot4: true },
        transform: {
          position: { x: 0, y: 10, z: 0 },
          rotation: { x: 0, y: 0, z: 0, w: 1 },
          scaling: { x: 5, y: 5, z: 5 },
        },
        mirrored: true,
        ...more,
      },
    },
  },
});
const design = (slots: unknown[], blend?: string) => ({
  id: 'a'.repeat(64),
  name: 'One',
  creator_id: 1,
  ship_type_id: 587,
  tier: { level: 1 },
  layout: { slots, ...(blend ? { pattern_blend_mode: blend } : {}) },
});
const file: DesignFile = {
  types: { 587: 500002 },
  slots: { 500002: [4, 3, 2, 1] },
  materials: { 10: material(10), 11: material(11), 12: material(12), 13: material(13) },
  patterns: { 20: { mask: 'mask-a.1', modes: [2, 1] }, 21: { mask: 'mask-b.2', modes: [0, 0] } },
};
const own = [material(1), material(2), material(3), material(4)];
const worn = (slots: unknown[], blend?: string) => {
  const parsed = parseDesign(design(slots, blend));
  return parsed && designPaint(parsed, file, 587, own);
};

describe('parseDesign', () => {
  it('reads a design as ESI returns it', () => {
    expect(parseDesign(design([coat(1, 10), pattern(5, 20), coat(6, 11)], 'nested'))).toEqual({
      typeId: 587,
      blend: 'nested',
      coats: { 1: 10, 6: 11 },
      patterns: {
        5: {
          id: 20,
          slots: [true, false, false, true],
          position: [0, 10, 0],
          rotation: [0, 0, 0, 1],
          scaling: [5, 5, 5],
          isMirrored: true,
        },
      },
    });
  });

  it('blends normally when no mode is given', () => {
    expect(parseDesign(design([coat(1, 10)]))?.blend).toBe('normal');
  });

  it.each([
    ['nothing', null],
    ['text', 'design'],
    ['no layout', { ship_type_id: 587 }],
    ['a hull that is no id', { ...design([]), ship_type_id: '587' }],
    ['slots that are no list', { ...design([]), layout: { slots: { 0: coat(1, 10) } } }],
    ['a slot twice', design([coat(1, 10), coat(1, 11)])],
    ['a slot past the eighth', design([coat(9, 10)])],
    ['a slot without a configuration', design([{ id: 1 }])],
    ['a pattern in a paint slot', design([pattern(1, 20)])],
    ['a paint in a pattern slot', design([coat(5, 10)])],
    ['an id that is no whole number', design([coat(1, 1.5)])],
    ['an unknown blend', design([coat(1, 10)], 'multiply')],
    ['a projection flag that is no boolean', design([pattern(5, 20, { projection: { slot1: 1 } })])],
    ['a mirrored flag that is no boolean', design([pattern(5, 20, { mirrored: 'yes' })])],
    ['no transform', design([pattern(5, 20, { transform: null })])],
    [
      'a scaling of zero',
      design([
        pattern(5, 20, {
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0, w: 1 },
            scaling: { x: 1, y: 0, z: 1 },
          },
        }),
      ]),
    ],
    ...[1e-40, -1e-9, 1e-7].map((x): [string, unknown] => [
      `a scaling of ${x}, whose inverse a shader cannot hold`,
      design([
        pattern(5, 20, {
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0, w: 1 },
            scaling: { x, y: 1, z: 1 },
          },
        }),
      ]),
    ]),
    [
      'a position that is not finite',
      design([
        pattern(5, 20, {
          transform: {
            position: { x: NaN, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0, w: 1 },
            scaling: { x: 1, y: 1, z: 1 },
          },
        }),
      ]),
    ],
    [
      'a rotation that is not a unit quaternion',
      design([
        pattern(5, 20, {
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0, w: 9 },
            scaling: { x: 1, y: 1, z: 1 },
          },
        }),
      ]),
    ],
  ])('refuses %s', (_, value) => {
    expect(parseDesign(value)).toBeNull();
  });
});

describe('designPaint', () => {
  it("puts each slot's coat on the material the faction maps it to, and the hull's own on the rest", () => {
    const paint = worn([coat(1, 10), coat(2, 11)]);
    expect(paint?.materials).toEqual([own[0], own[1], material(11), material(10)]);
    expect(paint?.colors).toBeNull();
  });

  it('names the material the tech slot maps to for the dark hull areas', () => {
    expect(worn([coat(1, 10)])?.design).toEqual({ blend: 'normal', dark: 0, missing: [] });
  });

  it('lays a pattern where its flags say, through the same map', () => {
    const [layer] = worn([pattern(5, 20), coat(6, 12)])!.pattern;
    expect(layer).toEqual({
      mask: 'mask-a.1',
      modes: [2, 1],
      source: 4,
      targets: [1, 0, 0, 1],
      material: material(12),
      rows: [0, 0.1, 0, -0.5, 0, 0, 0.1, 0.5, 1],
    });
  });

  it('lays two patterns in order, the second with its own material', () => {
    const layers = worn([pattern(7, 21), coat(8, 13), pattern(5, 20), coat(6, 12)], 'nested')!.pattern;
    expect(layers.map(({ mask, source, material }) => [mask, source, material?.gloss])).toEqual([
      ['mask-a.1', 4, 12],
      ['mask-b.2', 5, 13],
    ]);
  });

  it('draws no pattern without the first one', () => {
    expect(worn([pattern(7, 21), coat(8, 13)])?.pattern).toEqual([]);
    expect(worn([pattern(5, 99), coat(6, 12), pattern(7, 21), coat(8, 13)])?.pattern).toEqual([]);
  });

  it('leaves out what it does not know and keeps the rest', () => {
    const paint = worn([coat(1, 99), coat(2, 11), pattern(5, 20), coat(6, 12), pattern(7, 98)]);
    expect(paint?.materials?.[3]).toEqual(own[3]);
    expect(paint?.materials?.[2]).toEqual(material(11));
    expect(paint?.pattern).toHaveLength(1);
    expect(paint?.design?.missing).toEqual(['unknown-material', 'unknown-pattern']);
  });

  it('refuses another hull, and a hull that takes no design', () => {
    const parsed = parseDesign(design([coat(1, 10)]))!;
    const reason = (known: DesignFile, typeId: number) => () => designPaint(parsed, known, typeId, own);
    expect(reason(file, 588)).toThrow(/other-hull/);
    expect(reason({ ...file, types: {} }, 587)).toThrow(/hull-takes-no-design/);
    expect(reason({ ...file, types: { 587: 7 } }, 587)).toThrow(/hull-takes-no-design/);
  });

  it('counts nothing missing that the client would not draw either', () => {
    const subtracted = worn([pattern(5, 20), pattern(7, 21), coat(6, 12), coat(8, 99)], 'subtract');
    expect(subtracted?.design?.missing).toEqual([]);
    expect(worn([pattern(7, 99)])?.design?.missing).toEqual([]);
  });
});

describe('designReport', () => {
  const look = { blend: 'normal', dark: 0 } as const;
  it('tells a whole design from one with parts left out and one refused', () => {
    expect(designReport({ ...look, missing: [] }, null)).toEqual({ result: 'drawn' });
    expect(designReport({ ...look, missing: ['mask-unavailable'] }, null)).toEqual({
      result: 'partial',
      missing: ['mask-unavailable'],
    });
    expect(designReport(null, 'other-hull')).toEqual({ result: 'refused', reason: 'other-hull' });
    expect(designReport(null, null)).toEqual({ result: 'refused', reason: 'hull-unpainted' });
  });
});

describe('designSource', () => {
  const fetchMock = vi.fn();
  const skins = {
    types: { 587: ['mf4_t1', 'minmatarbase'] },
    factions: { minmatarbase: { glow: [1, 0, 0], materials: own } },
    designs: 'designs.ab12',
  };
  const answer = (index: unknown) =>
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => (url.endsWith('skins.json') ? index : file),
    }));
  const asked = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('paints/')).length;
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('reads the design file on the first design and once', async () => {
    answer(skins);
    const source = designSource(skinSource('https://ships.example/'));
    expect(asked()).toBe(0);
    expect((await source.paint(587, design([coat(1, 10)])))?.materials?.[3]).toEqual(material(10));
    await source.paint(587, design([coat(1, 11)]));
    expect(asked()).toBe(1);
  });

  it('asks for nothing when the design is malformed or the build has none', async () => {
    answer({ ...skins, designs: undefined });
    const source = designSource(skinSource('https://ships.example/'));
    await expect(source.paint(587, { nonsense: true })).rejects.toMatchObject({ reason: 'malformed' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(source.paint(587, design([coat(1, 10)]))).rejects.toMatchObject({
      reason: 'no-designs',
    });
    expect(asked()).toBe(0);
  });
});
