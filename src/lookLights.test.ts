import { describe, expect, it } from 'vitest';
import { readLookLights, wornLights, type HullLights } from './lookLights.ts';

describe('readLookLights', () => {
  it('reads what a look changes, and nothing from a file it does not know', () => {
    const file = { lamps: { rows: [] }, planes: { sets: [], tints: [] } };
    expect(readLookLights(file)).toBe(file);
    expect(readLookLights(null)).toEqual({});
    expect(readLookLights({ lamps: 3 })).toEqual({});
    expect(readLookLights({ glows: { sets: [] } })).toEqual({});
    expect(readLookLights({ planes: { sets: [{}], tints: [] } })).toEqual({});
  });
});

describe('wornLights', () => {
  const entry = { bones: [[1]], vertices: [], lights: [1, 2], cones: [1, 1] };
  const own: HullLights = {
    lights: [[1]],
    lightTones: [[2]],
    lightSizes: [1, 2, 0, 1],
    cones: [[3]],
    spins: entry,
    moves: null,
    planes: { sets: [], tints: [[1, 1, 1]] },
    glows: { sets: [], tints: [] },
  } as unknown as HullLights;

  it("puts the look's lamps on their parts and forgets the hull's own", () => {
    const worn = wornLights(own, { lamps: { rows: [], parts: [0, 1] } });
    expect(worn.spins).toEqual({ ...entry, lights: [0, 1] });
    expect([worn.lights, worn.lightTones, worn.lightSizes, worn.moves]).toEqual([
      [],
      null,
      null,
      null,
    ]);
    expect(worn.planes).toBe(own.planes);
    const bare = wornLights(own, { lamps: { rows: [] }, cones: [] });
    expect(bare.spins).toEqual({ bones: [[1]], vertices: [] });
    expect(bare.cones).toEqual([]);
  });

  it("keeps the hull's own lights where the look says nothing", () => {
    expect(wornLights(own, {})).toEqual(own);
    expect(wornLights(own, {}).spins).toBe(entry);
  });
});
