import { describe, expect, it } from 'vitest';
import { subsystemEntry, subsystemHulls } from './hologramSubsystems.mjs';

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
