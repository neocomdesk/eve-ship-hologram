import { describe, expect, it } from 'vitest';
import {
  MAX_SPOTLIGHTS,
  modifyColor,
  parseFactionSpotlights,
  pickSpotlights,
  spotlightTextures,
} from './hologramSpotlights.mjs';
import { MAX_SPOTLIGHTS as VIEWER_MAX, SPOTLIGHT_NUMBERS } from '../../src/spotlights.ts';

function table(strings, encoding) {
  const body = Buffer.from(strings.join('\0') + '\0', encoding);
  const out = Buffer.alloc(6 + body.length);
  out.writeUInt32LE(2 + body.length, 0);
  body.copy(out, 6);
  return out;
}

function blackObject(strings, className, members) {
  const id = (name) => {
    const bytes = Buffer.alloc(2);
    bytes.writeUInt16LE(strings.indexOf(name));
    return bytes;
  };
  const uint = (value) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  };
  const floats = (values) => {
    const bytes = Buffer.alloc(values.length * 4);
    values.forEach((value, i) => bytes.writeFloatLE(value, i * 4));
    return bytes;
  };
  const body = Buffer.concat([
    id(className),
    ...members.flatMap(([name, kind, value]) => [
      id(name),
      kind === 'string' ? id(value) : kind === 'uint' ? uint(value) : floats(value),
    ]),
  ]);
  return Buffer.concat([uint(1), uint(body.length), body]);
}

const file = (strings, ...objects) =>
  Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([], 'utf16le'), ...objects]);

describe('parseFactionSpotlights', () => {
  const strings = [
    'EveSOFDataFactionSpotlightSet',
    'groupIndex',
    'name',
    'coneColor',
    'spriteColor',
    'flareColor',
    'hangar',
  ];

  it('reads the cone, flare and sprite colour of each group', () => {
    const bytes = file(
      strings,
      Buffer.alloc(6),
      blackObject(strings, 'EveSOFDataFactionSpotlightSet', [
        ['groupIndex', 'uint', 2],
        ['name', 'string', 'hangar'],
        ['coneColor', 'floats', [1, 0.5, 0.25, 1]],
        ['spriteColor', 'floats', [0, 1, 0, 1]],
        ['flareColor', 'floats', [2, 2, 2, 1]],
      ])
    );
    expect(parseFactionSpotlights(bytes)).toEqual({
      2: { cone: [1, 0.5, 0.25], sprite: [0, 1, 0], flare: [2, 2, 2] },
    });
  });

  it('is empty for a faction without spotlight sets', () => {
    expect(parseFactionSpotlights(file(['x'], Buffer.alloc(12)))).toEqual({});
  });
});

describe('modifyColor', () => {
  it('scales the HSV saturation and value of a colour, after bringing it to at most 1', () => {
    expect(modifyColor([1, 0.5, 0], 1, 1)).toEqual([1, 0.5, 0]);
    expect(modifyColor([2, 1, 0], 1, 0.5)).toEqual([0.5, 0.25, 0]);
    const grey = modifyColor([1, 0.5, 0], 0, 1);
    grey.forEach((value) => expect(value).toBeCloseTo(1, 6));
    const half = modifyColor([1, 0, 0], 0.5, 1);
    expect(half[0]).toBeCloseTo(1, 6);
    expect(half[1]).toBeCloseTo(0.5, 6);
    expect(half[2]).toBeCloseTo(0.5, 6);
  });
});

const matrix = (scale, at) => [scale[0], 0, 0, 0, 0, scale[1], 0, 0, 0, 0, scale[2], 0, ...at, 1];
const spot = (extra = {}) => ({
  transform: matrix([6, 6, 20], [10, 20, 100]),
  colorType: 36,
  groupIndex: 0,
  spriteScale: [8, 16, 4],
  coneIntensity: [0.5],
  flareIntensity: [1],
  spriteIntensity: [2],
  ...extra,
});
const set = (items, extra = {}) => ({
  coneTextureResPath: 'res:/texture/cone.dds',
  glowTextureResPath: 'res:/texture/glow.dds',
  zOffset: [0.1],
  items,
  ...extra,
});
const colors = { PrimarySpotlight: [1, 0.5, 0], Hull: [0, 0, 1] };

describe('pickSpotlights', () => {
  it('puts each spotlight in the ring frame with its sprite scale and SOF6 colours', () => {
    const [picked] = pickSpotlights({
      sets: [set([spot()])],
      sof6: true,
      colors,
      centre: [0, 0, 0],
      size: 100,
    });
    expect(picked.cone).toBe('res:/texture/cone.dds');
    expect(picked.glow).toBe('res:/texture/glow.dds');
    expect(picked.zOffset).toBe(0.1);
    const [item] = picked.items;
    expect(item.slice(0, 12)).toEqual([0.06, 0, 0, 0, 0.06, 0, 0, 0, 0.2, 0.1, 0.2, 1]);
    expect(item.slice(12, 15)).toEqual([0.08, 0.16, 0.04]);
    const cone = modifyColor([1, 0.5, 0], 0.75, 0.5).map((value) => value * 0.5);
    const flare = modifyColor([1, 0.5, 0], 1, 1);
    const sprite = modifyColor([1, 0.5, 0], 0.9, 0.75).map((value) => value * 2);
    expect(item.slice(15, 24)).toEqual([...cone, ...flare, ...sprite].map((v) => +v.toFixed(4)));
    expect(item[24]).toBe(0);
  });

  it('shows a SOF6 set only to a faction that wears its group', () => {
    const count = (groups) =>
      pickSpotlights({
        sets: [set([spot()]), set([spot(), spot()], { visibilityGroup: 'police' })],
        sof6: true,
        colors,
        centre: [0, 0, 0],
        size: 1,
        groups,
      }).map(({ items }) => items.map((item) => item[24]));
    expect(count(undefined)).toEqual([[0]]);
    expect(count(['primary', 'police'])).toEqual([[0], [-1, -1]]);
    expect(count(['police'])).toEqual([[-1, -1]]);
  });

  it('defaults a SOF6 spotlight to the hull colour, as CCP does', () => {
    const [picked] = pickSpotlights({
      sets: [set([spot({ colorType: undefined })])],
      sof6: true,
      colors,
      centre: [0, 0, 0],
      size: 1,
    });
    expect(picked.items[0].slice(18, 21)).toEqual([0, 0, 1]);
  });

  it('takes the faction spotlight set of the group on a hull that is not SOF6, skipping a group it lacks', () => {
    const [picked] = pickSpotlights({
      sets: [set([spot({ groupIndex: 2 }), spot({ groupIndex: 5 })], { visibilityGroup: 'x' })],
      sof6: false,
      colors,
      factionSpots: { 2: { cone: [1, 1, 1], flare: [0, 1, 0], sprite: [1, 0, 0] } },
      centre: [0, 0, 0],
      size: 1,
    });
    expect(picked.items).toHaveLength(1);
    expect(picked.items[0].slice(15, 24)).toEqual([0.5, 0.5, 0.5, 0, 1, 0, 2, 0, 0]);
  });

  it('draws only the primary visibility group on a SOF6 hull', () => {
    const picked = pickSpotlights({
      sets: [set([spot()], { visibilityGroup: 'infested' }), set([spot()])],
      sof6: true,
      colors,
      centre: [0, 0, 0],
      size: 1,
    });
    expect(picked).toHaveLength(1);
  });

  it('marks the spotlights that are also the old cones, by their index among them', () => {
    const picked = pickSpotlights({
      sets: [set([spot(), spot()]), set([spot()])],
      sof6: true,
      colors,
      centre: [0, 0, 0],
      size: 1,
    });
    expect(picked.flatMap((s) => s.items.map((item) => item[24]))).toEqual([0, 1, -1]);
  });

  it('skips an item without a transform and keeps at most MAX_SPOTLIGHTS', () => {
    const many = Array.from({ length: MAX_SPOTLIGHTS + 5 }, () => spot());
    const picked = pickSpotlights({
      sets: [set([{ coneIntensity: [1] }, ...many])],
      sof6: true,
      colors,
      centre: [0, 0, 0],
      size: 1,
    });
    expect(picked[0].items).toHaveLength(MAX_SPOTLIGHTS);
    expect(MAX_SPOTLIGHTS).toBe(VIEWER_MAX);
    expect(picked[0].items[0]).toHaveLength(SPOTLIGHT_NUMBERS);
  });
});

describe('spotlightTextures', () => {
  it('lists each cone and glow texture once', () => {
    const picked = [
      { cone: 'a', glow: 'b' },
      { cone: 'a', glow: 'c' },
    ];
    expect(spotlightTextures([picked, picked])).toEqual(['a', 'b', 'c']);
  });
});
