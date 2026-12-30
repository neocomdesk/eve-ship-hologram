import { describe, expect, it } from 'vitest';
import { designComponents, designSlots, designTypes } from './hologramDesigns.mjs';

const row = (id, category, resourceFile, more = {}) => ({
  _key: id,
  category,
  resourceFile,
  projectionTypeU: 'repeat',
  projectionTypeV: 'repeat',
  ...more,
});

describe('designComponents', () => {
  it('names a nanocoating or metallic by its material record', () => {
    const { materials } = designComponents([
      row(1, 1, 'res:/dx9/model/SpaceObjectFactory/materials/cosm_red_001.red'),
      row(2, 3, 'res:/dx9/model/spaceobjectfactory/materials/Cosm_Gold.red'),
    ]);
    expect(materials).toEqual(new Map([[1, 'cosm_red_001'], [2, 'cosm_gold']]));
  });

  it('keeps a pattern with its mask and the edge each axis has', () => {
    const { patterns } = designComponents([
      row(9, 2, 'res:/texture/projection/a.dds', {
        projectionTypeU: 'clamp-to-border',
        projectionTypeV: 'clamp-to-edge',
      }),
      row(10, 2, 'res:/texture/projection/b.dds'),
    ]);
    expect(patterns.get(9)).toEqual({ mask: 'res:/texture/projection/a.dds', modes: [2, 1] });
    expect(patterns.get(10).modes).toEqual([0, 0]);
  });

  it('reports a component it cannot read instead of guessing', () => {
    const { materials, patterns, problems } = designComponents([
      row(1, 7, 'res:/a.red'),
      row(2, 2, 'res:/b.dds', { projectionTypeU: 'mirror' }),
    ]);
    expect([materials.size, patterns.size, problems.length]).toEqual([0, 0, 2]);
  });
});

describe('designSlots', () => {
  it('lists the hull material each of the four slots paints, by faction', () => {
    const slots = designSlots([
      {
        _key: 500001,
        _value: [
          { materialID: 3, slotID: 1 },
          { materialID: 2, slotID: 2 },
          { materialID: 4, slotID: 3 },
          { materialID: 1, slotID: 4 },
        ],
      },
    ]);
    expect(slots).toEqual({ 500001: [3, 2, 4, 1] });
  });

  it('leaves out a faction whose slots are not the four materials once each', () => {
    expect(designSlots([{ _key: 1, _value: [{ materialID: 3, slotID: 1 }] }])).toEqual({});
  });
});

describe('designTypes', () => {
  it('lists the built types whose faction has slots, without those that allow no design', () => {
    const types = new Map([
      [587, { factionID: 500002 }],
      [670, { factionID: 500002 }],
      [700, { factionID: 42 }],
      [701, {}],
    ]);
    expect(
      designTypes({
        built: [587, 670, 700, 701],
        types,
        slots: { 500002: [4, 3, 2, 1] },
        configurations: [
          { _key: 5, config: [1, 2], allowAllShips: true },
          { _key: 6, ships: [670] },
        ],
      })
    ).toEqual({ 587: 500002 });
  });
});
