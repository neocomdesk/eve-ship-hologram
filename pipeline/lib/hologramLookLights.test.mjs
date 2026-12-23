import { describe, expect, it } from 'vitest';
import {
  lookLightsEntry,
  otherLampBones,
  pickLookLights,
  splitLampRuns,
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

describe('otherLampBones and splitLampRuns', () => {
  it("measures the bones of the other groups' lamps, then leaves the hull's own runs as they were", () => {
    const { lamps } = hull();
    expect(otherLampBones(lamps)).toEqual([4, 0]);
    const entry = { bones: [[], []], lights: [1, 2, 2, 1, 0, 1] };
    expect(splitLampRuns(entry, [7, 7, 4, 0], 2)).toEqual({
      entry: { bones: [[], []], lights: [1, 2] },
      parts: { 7: 1, 4: 2 },
    });
  });

  it('names no runs for a hull whose own lamps all stay still', () => {
    const { entry, parts } = splitLampRuns({ bones: [[]], lights: [0, 1, 1, 1] }, [null, 4], 1);
    expect(entry).toEqual({ bones: [[]] });
    expect(parts).toEqual({ 4: 1 });
    expect(splitLampRuns(null, [], 0)).toEqual({ entry: null, parts: {} });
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
