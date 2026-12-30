import { describe, expect, it } from 'vitest';
import { lostEffects } from './lostEffects.mjs';

const tables = {
  types: new Map([
    [1, { groupID: 54 }],
    [2, { groupID: 54 }],
    [3, { groupID: 74 }],
    [4, { groupID: 74 }],
    [5, { groupID: 999 }],
  ]),
  groups: new Map([
    [54, { name: { en: 'Mining Laser' } }],
    [74, { name: { en: 'Hybrid Weapon' } }],
  ]),
};
const files = new Map([
  [1, 'miner'],
  [2, 'deep'],
  [3, 'rail'],
  [4, 'blaster'],
  [5, 'dish'],
]);
const lost = (models, written = ['cloak']) =>
  lostEffects({ tables, files, models: new Map(models), looks: ['cloak'], written });

describe('lostEffects', () => {
  it('names a weapon group none of whose turrets fires', () => {
    const models = [['miner', {}], ['deep', {}], ['rail', { weapon: 'r' }], ['blaster', {}], ['dish', {}]];
    expect(lost(models)).toEqual([
      'no Mining Laser fires any more: none of its 2 turret models has a firing effect',
    ]);
  });

  it('says nothing while each group still has one that fires', () => {
    expect(lost([['miner', { weapon: 'm' }], ['deep', {}], ['rail', { weapon: 'r' }]])).toEqual([]);
  });

  it('names a group whose turrets were not built at all', () => {
    expect(lost([['miner', { weapon: 'm' }]])).toEqual([
      'no Hybrid Weapon fires any more: none of its 2 turret models has a firing effect',
    ]);
  });

  it('names a module look that was not written', () => {
    const models = [['miner', { weapon: 'm' }], ['rail', { weapon: 'r' }]];
    expect(lost(models, [])).toEqual(['the module look cloak was not written']);
  });
});
