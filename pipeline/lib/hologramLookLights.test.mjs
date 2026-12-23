import { describe, expect, it } from 'vitest';
import {
  lookLightsEntry,
  lookLightsProblems,
  otherLampBones,
  pickLookLights,
} from './hologramLookLights.mjs';

const lamp = (x, extra = {}) => ({ position: [x, 0, 0], maxScale: [10], colorType: 1, ...extra });
const plane = (group) => ({
  visibilityGroup: group,
  layer1MapResPath: 'res:/a.dds',
  layer2MapResPath: 'res:/a.dds',
  maskMapResPath: 'res:/m.dds',
  items: [{ position: [0, 0, 0], scaling: [1, 1, 1], colorType: 0 }],
});
const hull = (extra = {}) => ({
  lamps: [
    { items: [lamp(1)] },
    { visibilityGroup: 'goldrush', skinned: true, items: [lamp(2, { boneIndex: 4 }), lamp(3)] },
  ],
  lampParts: { 4: 2 },
  spots: [
    {
      items: [
        { transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], coneIntensity: [0.5] },
      ],
    },
  ],
  planes: [plane('goldrush')],
  decals: [],
  centre: [0, 0, 0],
  size: 1,
  seenFrom: 1,
  sof6: true,
  states: [],
  parts: [],
  ...extra,
});
const xs = (rows) => rows.map(([x]) => x);

describe('pickLookLights', () => {
  it("adds the lamps and planes of the groups a faction wears to the hull's own", () => {
    const { lamps, planes, cones, glows } = pickLookLights(hull(), ['primary', 'goldrush']);
    expect(xs(lamps.rows).toSorted()).toEqual([1, 2, 3]);
    expect(planes.sets).toHaveLength(1);
    expect(cones).toBeUndefined();
    expect(glows).toBeUndefined();
  });

  it('drops the lamps and cones of the hull for a faction that does not wear primary', () => {
    const { lamps, cones } = pickLookLights(hull(), ['goldrush']);
    expect(xs(lamps.rows).toSorted()).toEqual([2, 3]);
    expect(cones).toEqual([]);
  });

  it('names the moving part each lamp rides, in the order of its rows', () => {
    const { lamps } = pickLookLights(hull(), ['goldrush']);
    const at = xs(lamps.rows).indexOf(2);
    expect(lamps.parts).toEqual(at === 0 ? [2, 1, 0, 1] : [0, 1, 2, 1]);
  });

  it('says nothing of a faction whose groups the hull has no lights in', () => {
    expect(pickLookLights(hull(), ['primary', 'yoiul'])).toBeNull();
  });

  it('keeps the planes and cones of a hull that is not SOF6, where the engine shows every group', () => {
    const picked = pickLookLights(hull({ sof6: false }), ['goldrush']);
    expect(Object.keys(picked)).toEqual(['lamps']);
  });
});

describe('otherLampBones', () => {
  it("measures the bones of the other groups' lamps", () => {
    expect(otherLampBones(hull().lamps)).toEqual([4, 0]);
  });
});

describe('lookLightsProblems', () => {
  it('names the kinds that lose a set or a decal', () => {
    const planes = { sets: [{ maps: ['res:/a.dds'] }] };
    expect(lookLightsProblems({ planes }, new Map([['res:/a.dds', 'a']]))).toEqual([]);
    expect(lookLightsProblems({ planes, glowsDropped: 2 }, new Map())).toEqual([
      'a plane set lacks a texture, so it is not drawn',
      '2 glow decals are over the limits, so are not drawn',
    ]);
  });
});

describe('lookLightsEntry', () => {
  it("paints a look's planes in its faction's colours and names their files", () => {
    const picked = pickLookLights(hull(), ['primary', 'goldrush']);
    const files = new Map([
      ['res:/a.dds', 'a.1'],
      ['res:/m.dds', 'm.2'],
    ]);
    const { planes, lamps } = lookLightsEntry(picked, files, {}, {});
    expect(planes.sets[0].maps).toEqual(['a.1', 'a.1', 'm.2']);
    expect(planes.tints).toHaveLength(1);
    expect(lamps).toEqual(picked.lamps);
    expect(lookLightsEntry(picked, new Map(), {}, {}).planes.sets).toEqual([]);
  });
});
