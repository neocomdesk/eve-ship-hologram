import { describe, expect, it } from 'vitest';
import { drawnSubsystems, joinedBanners, subsystemEntry, subsystemHulls } from './hologramSubsystems.mjs';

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
