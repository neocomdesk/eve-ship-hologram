import { describe, expect, it } from 'vitest';
import { readLookLights, withLookParts } from './lookLights.ts';

describe('readLookLights', () => {
  it('reads what a look changes, and nothing from a file it does not know', () => {
    const file = { lamps: { rows: [] }, planes: { sets: [], tints: [] } };
    expect(readLookLights(file)).toBe(file);
    expect(readLookLights(null)).toEqual({});
    expect(readLookLights({ lamps: 3 })).toEqual({});
    expect(readLookLights({ glows: { sets: [] } })).toEqual({});
  });
});

describe('withLookParts', () => {
  const entry = { bones: [[1]], lights: [1, 2], cones: [1, 1] };

  it("puts the look's lamps on their parts and forgets the hull's own", () => {
    expect(withLookParts(entry, { lamps: { rows: [], parts: [0, 1] } })).toEqual({
      ...entry,
      lights: [0, 1],
    });
    expect(withLookParts(entry, { lamps: { rows: [] }, cones: [] })).toEqual({ bones: [[1]] });
  });

  it('keeps the very entry when the look changes neither', () => {
    expect(withLookParts(entry, {})).toBe(entry);
    expect(withLookParts(null, { cones: [] })).toBeNull();
  });
});
