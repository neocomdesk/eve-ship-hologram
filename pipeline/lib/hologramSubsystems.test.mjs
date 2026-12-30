import { describe, expect, it } from 'vitest';
import {
  bodiesOf,
  bodyGeometry,
  bodyParts,
  boxFrame,
  drawnSubsystems,
  joinedBanners,
  joinedHull,
  shipOfBody,
  subsystemEntry,
  subsystemHulls,
} from './hologramSubsystems.mjs';

const at = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

describe('subsystemHulls', () => {
  it('maps subsystem types to their t3 hull, skipping other categories and hulls', () => {
    const types = new Map([
      [45601, { groupID: 956, graphicID: 21760, published: true }],
      [45602, { groupID: 956, graphicID: 21761, published: false }],
      [29984, { groupID: 963, graphicID: 20215, published: true }],
      [45603, { groupID: 956, graphicID: 99, published: true }],
    ]);
    const groups = new Map([
      [956, { categoryID: 32 }],
      [963, { categoryID: 6 }],
    ]);
    const graphics = new Map([
      [21760, { sofHullName: 'csc1_t3_s3v1' }],
      [21761, { sofHullName: 'csc1_t3_s3v2' }],
      [20215, { sofHullName: 'csc1_t3' }],
      [99, { sofHullName: 'csc1_t3' }],
    ]);
    expect([...subsystemHulls({ types, groups, graphics })]).toEqual([[45601, 'csc1_t3_s3v1']]);
  });
});

describe('subsystemEntry', () => {
  it('carries the hull-local mounts and the offset the next subsystem takes', () => {
    const entry = subsystemEntry({
      locatorTurrets: [{ name: 'locator_turret_1a', transform: at(5, 6, 7) }],
      locatorSets: [{ name: 'next_subsystem', locators: [{ position: [0, 1, -2] }] }],
    });
    expect(entry.next).toEqual([0, 1, -2]);
    expect(entry.mounts.locator_turret_[0].slice(0, 2)).toEqual([1, 0]);
    expect(entry.mounts.locator_turret_[0].slice(14)).toEqual([5, 6, 7, 1]);
  });

  it('has no offset for the last subsystem and no mounts for one with none', () => {
    const last = subsystemEntry({
      locatorTurrets: [{ name: 'locator_turret_8a', transform: at(0, 0, 0) }],
    });
    expect(last.next).toBeNull();
    expect(subsystemEntry({ locatorTurrets: [] }).mounts).toEqual({});
  });
});

describe('drawnSubsystems', () => {
  const map = (name) => ({ textures: [{ resFilePath: `res:/ship/csc1/${name}/${name}_a.dds` }] });

  it('names the subsystems the one mesh of the hull is made of, in the order of their slots', () => {
    const areas = ['csc1_t3_s4v3', 'csc1_t3_s2v2', 'csc1_t3_s1v2', 'csc1_t3_s2v2'].map(map);
    expect(drawnSubsystems('csc1_t3', areas)).toEqual([
      'csc1_t3_s1v2',
      'csc1_t3_s2v2',
      'csc1_t3_s4v3',
    ]);
  });

  it('names none for any other hull', () => {
    expect(drawnSubsystems('cc1_t1', [map('cc1_t1'), map('csc1_t3_s1v1'), {}])).toEqual([]);
  });
});

describe('joinedBanners', () => {
  it('moves the banners of each subsystem by the offsets of the ones before it', () => {
    const hull = (next, ...positions) => ({
      sof6: true,
      ...(next ? { locatorSets: [{ name: 'next_subsystem', locators: [{ position: next }] }] } : {}),
      bannerSets: positions.map((position) => ({
        visibilityGroup: 'police',
        banners: [{ usage: 1, position }],
      })),
    });
    const sets = joinedBanners([
      hull([0, 10, 1], [1, 2, 3]),
      hull([0, 5, -4]),
      hull(null, [1, 0, 0], undefined),
    ]);
    expect(sets.map(({ items }) => items[0])).toEqual([
      { usage: 1, position: [1, 2, 3] },
      { usage: 1, position: [1, 15, -3] },
      { usage: 1, position: [0, 15, -3] },
    ]);
    expect(sets[0].visibilityGroup).toBe('police');
  });
});

describe('bodiesOf', () => {
  it('names one body for each choice of the four subsystems', () => {
    const known = ['csc1_t3_s1v2', 'csc1_t3_s1v1', 'csc1_t3_s2v1', 'csc1_t3_s3v3', 'csc1_t3_s4v2'];
    expect(bodiesOf('csc1_t3', [...known, 'asc1_t3_s1v3'])).toEqual(['csc1_t3_1132', 'csc1_t3_2132']);
    expect(bodyParts('csc1_t3_2132')).toEqual([known[0], known[2], known[3], known[4]]);
    expect(shipOfBody('csc1_t3_2132')).toBe('csc1_t3');
  });

  it('names none for a ship that lacks a slot, and no other hull is a body', () => {
    expect(bodiesOf('csc1_t3', ['csc1_t3_s1v1', 'csc1_t3_s2v1'])).toEqual([]);
    expect(['csc1_t3', 'csc1_t3_s1v1', 'mde3_t3'].map(bodyParts)).toEqual([null, null, null]);
  });
});

it("finds the client's joined mesh of a body", () => {
  const geometryResFilePath = 'res:/ship/csc1/csc1_T3_s1v2/csc1_T3_s1v2.gr2';
  expect(bodyGeometry([{ geometryResFilePath }], bodyParts('csc1_t3_2132'))).toBe(
    'res:/ship/csc1/csc1_t3_all/csc1_t3_2132.gr2'
  );
});

describe('joinedHull', () => {
  const next = (position) => ({ name: 'next_subsystem', locators: [{ position }] });
  const core = {
    name: 'core',
    sof6: true,
    boundingSphere: [0, 0, 0, 2],
    shapeEllipsoidRadius: [1, 2, 3],
    opaqueAreas: [{ name: 'hull', index: 1 }, { name: 'sails' }],
    childSets: [{ items: ['core effect'] }],
    controllers: [{ path: 'core' }],
    spriteSets: [{ name: 'a', items: [{ position: [1, 0, 0] }, {}] }],
    locatorTurrets: [{ name: 'locator_turret_1a', transform: at(1, 1, 1) }],
    locatorSets: [next([0, 0, -5]), { name: 'damage', locators: [{ position: [1, 1, 1] }] }],
  };
  const middle = { boundingSphere: [0, 0, 0, 2], opaqueAreas: [{}], locatorSets: [next([0, 2, 0])] };
  const tail = {
    boundingSphere: [0, 0, 0, 2],
    opaqueAreas: [{}, { name: 'area_booster', index: 1 }],
    childSets: [{ items: ['tail effect'] }],
    controllers: [{ path: 'tail' }],
    spotlightSets: [{ items: [{ transform: at(0, 0, 1) }] }],
    locatorSets: [{ name: 'damage', locators: [{ position: [0, 0, 0] }] }],
    booster: { alwaysOn: true, items: [{ transform: at(0, 1, 0) }] },
  };
  const joined = joinedHull([core, middle, tail]);

  it('moves what each part carries by the offsets of the parts before it', () => {
    expect(joined.spriteSets[0].items.map(({ position }) => position)).toEqual([
      [1, 0, 0],
      [0, 0, 0],
    ]);
    expect(joined.spotlightSets[0].items[0].transform).toEqual(at(0, 2, -4));
    expect(joined.booster).toEqual({ alwaysOn: true, items: [{ transform: at(0, 3, -5) }] });
    expect(joined.locatorTurrets[0].transform).toEqual(at(1, 1, 1));
    expect(joined.locatorSets).toEqual([
      { name: 'damage', locators: [{ position: [1, 1, 1] }, { position: [0, 2, -5] }] },
    ]);
  });

  it("counts the areas on over the parts, as the joined mesh's groups run", () => {
    expect(joined.opaqueAreas.map(({ index }) => index)).toEqual([1, 0, 2, 3, 4]);
  });

  it('takes effects, controllers and the shield shape from the core only', () => {
    expect(joined.childSets).toEqual(core.childSets);
    expect(joined.controllers).toEqual(core.controllers);
    expect(joined.shapeEllipsoidRadius).toEqual([1, 2, 3]);
  });

  it('holds every part in its bounding sphere', () => {
    const [x, y, z, radius] = joined.boundingSphere;
    for (const centre of [
      [0, 0, 0],
      [0, 0, -5],
      [0, 2, -5],
    ])
      expect(Math.hypot(x - centre[0], y - centre[1], z - centre[2]) + 2).toBeLessThan(
        radius + 1e-9
      );
    expect(radius).toBeLessThan(5);
  });
});

it('frames a body by the box of its vertices', () => {
  const frame = boxFrame([
    [0, 0, 0],
    [2, 4, 6],
  ]);
  expect(frame).toEqual({ centre: [1, 2, 3], size: 3 });
});
