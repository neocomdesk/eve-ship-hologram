import { describe, expect, it } from 'vitest';
import { opaqueEntries, opaqueKey, opaqueModels } from './hologramOpaques.mjs';

const part = (over = {}) => ({
  mesh: 'res:/a.gr2',
  first: 0,
  count: 1,
  textures: [
    { name: 'NormalMap', resFilePath: 'res:/n.dds' },
    { name: 'AlbedoMap', resFilePath: 'res:/a.dds' },
  ],
  frame: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.123456, -0, 3, 1],
  group: 'primary',
  ...over,
});

describe('opaqueModels', () => {
  it('names one model for every mesh, groups and texture set, however often it is placed', () => {
    const models = opaqueModels({
      one__base: [part(), part({ part: 2 }), part({ first: 1 })],
      two__base: [part({ textures: [...part().textures].reverse() })],
    });
    expect([...models.keys()]).toEqual([opaqueKey(part()), opaqueKey(part({ first: 1 }))]);
    expect(models.get(opaqueKey(part()))).toMatchObject({ mesh: 'res:/a.gr2', first: 0, count: 1 });
  });
});

describe('opaqueEntries', () => {
  const built = new Map([[opaqueKey(part()), { mesh: 'm.1', set: 's.1', normal: 'n.1' }]]);

  it('lists a model once per hull with a mount row for each place, in turret mount rows', () => {
    const entries = opaqueEntries({ one__base: [part(), part({ part: 2 })] }, built);
    expect(entries).toEqual({
      one__base: [
        {
          mesh: 'm.1',
          set: 's.1',
          normal: 'n.1',
          mounts: [
            [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.1235, 0, 3, 1],
            [0, 2, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.1235, 0, 3, 1],
          ],
        },
      ],
    });
  });

  it('leaves out a model that could not be built, and a hull left with none', () => {
    expect(opaqueEntries({ one__base: [part({ first: 5 })] }, built)).toEqual({});
  });
});
