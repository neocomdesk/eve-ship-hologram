import { describe, expect, it } from 'vitest';
import {
  locatorPart,
  parseTurretSet,
  turretGraphics,
  turretIndex,
  turretModelName,
  turretMounts,
} from './hologramTurrets.mjs';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x, y, z) => [...IDENTITY.slice(0, 12), x, y, z, 1];

describe('turretMounts', () => {
  it('groups locators by prefix, sorted by slot then letter, with the part each follows', () => {
    const mounts = turretMounts(
      [
        { name: 'locator_turret_2b', transform: at(4, 0, 0) },
        { name: 'locator_turret_1b', transform: at(2, 0, 0) },
        { name: 'locator_launcher_1a', transform: at(9, 0, 0) },
        { name: 'locator_turret_1a', transform: at(1, 0, 0) },
        { name: 'locator_turret_2a', transform: at(3, 0, 0) },
      ],
      (name) => (name === 'locator_turret_2b' ? 5 : 0)
    );
    expect(Object.keys(mounts)).toEqual(['locator_launcher_', 'locator_turret_']);
    expect(mounts.locator_turret_.map(([group, part, ...m]) => [group, part, m[12]])).toEqual([
      [1, 0, 1],
      [1, 0, 2],
      [2, 0, 3],
      [2, 5, 4],
    ]);
    expect(mounts.locator_launcher_[0]).toEqual([1, 0, ...at(9, 0, 0)]);
  });

  it('leaves out a locator with no matrix or a name that is not a mount', () => {
    expect(
      turretMounts([
        { name: 'locator_turret_1a' },
        { name: 'locator_turret', transform: IDENTITY },
        undefined,
      ])
    ).toBeNull();
  });

  it('takes a mount from the bone of its name at its bind pose, as the game prefers the joint', () => {
    const turned = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, -13, -86, -47, 1];
    const joints = new Map([
      ['locator_turret_1a', turned],
      ['locator_turret_2a', at(0, 0, 0)],
    ]);
    const mounts = turretMounts(
      [{ name: 'Locator_Turret_1a', transform: at(9, 9, 9).with(0, 9.77) }],
      () => 0,
      joints
    );
    expect(mounts.locator_turret_).toEqual([
      [1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 86, -13, 47, 1],
      [2, 0, ...at(0, 0, 0)],
    ]);
  });

  it('keeps a mirrored or scaled matrix as CCP wrote it, rounded', () => {
    const mirrored = [-1.3, 0, 0, 0, 0, 1.3, 0, 0, 0, 0, 1.3, 0, 1.234567, 0, 0, 1];
    const [[, , ...matrix]] = turretMounts([{ name: 'locator_turret_1a', transform: mirrored }])
      .locator_turret_;
    expect(matrix).toEqual([-1.3, 0, 0, 0, 0, 1.3, 0, 0, 0, 0, 1.3, 0, 1.2346, 0, 0, 1]);
  });
});

describe('locatorPart', () => {
  const bones = [
    { name: 'Root', parent: -1 },
    { name: 'Arm', parent: 0 },
    { name: 'locator_turret_1a', parent: 1 },
    { name: 'locator_turret_1b', parent: 0 },
  ];

  it('follows the nearest bone up the skeleton that is a listed part', () => {
    expect(locatorPart(bones, [0, 3, 0, 0], 'LOCATOR_TURRET_1A')).toBe(3);
  });

  it('is the locator bone itself when that is listed', () => {
    expect(locatorPart(bones, [0, 3, 7, 0], 'locator_turret_1a')).toBe(7);
  });

  it('is 0, held still, when no bone up the chain moves or the name is not a bone', () => {
    expect(locatorPart(bones, [0, 3, 0, 0], 'locator_turret_1b')).toBe(0);
    expect(locatorPart(bones, [0, 3, 0, 0], 'locator_turret_9a')).toBe(0);
  });

  it('stops on a skeleton whose parents loop', () => {
    const looped = [
      { name: 'a', parent: 1 },
      { name: 'b', parent: 0 },
    ];
    expect(locatorPart(looped, [0, 0], 'a')).toBe(0);
  });
});

function black(root) {
  const strings = [];
  const index = (value) => {
    if (!strings.includes(value)) strings.push(value);
    const bytes = Buffer.alloc(2);
    bytes.writeUInt16LE(strings.indexOf(value));
    return bytes;
  };
  const uint = (value) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  };
  const value = (content) => {
    if (Array.isArray(content) && Array.isArray(content[0]))
      return Buffer.concat([uint(content.length), ...content.map(object)]);
    if (Array.isArray(content) && typeof content[0] === 'string') return object(content);
    if (Array.isArray(content)) return Buffer.from(new Float32Array(content).buffer);
    if (typeof content === 'string') return index(content);
    if (content.rows) {
      const head = Buffer.alloc(6);
      head.writeUInt32LE(content.rows.length);
      head.writeUInt16LE(content.size, 4);
      return Buffer.concat([head, ...content.rows.map(() => Buffer.alloc(content.size))]);
    }
    if ('float' in content) return Buffer.from(new Float32Array([content.float]).buffer);
    return uint(content.uint);
  };
  function object([className, fields]) {
    const body = Buffer.concat([
      index(className),
      ...Object.entries(fields).flatMap(([name, content]) => [index(name), value(content)]),
    ]);
    return Buffer.concat([uint(1), uint(body.length), body]);
  }
  const table = (names, encoding) => {
    const body = Buffer.from(names.join('\0') + '\0', encoding);
    return Buffer.concat([uint(2 + body.length), Buffer.alloc(2), body]);
  };
  const body = object(root);
  return Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([], 'utf16le'), body]);
}

const texture = (name, path) => ['TriTextureParameter', { name, resourcePath: path }];

describe('parseTurretSet', () => {
  const turret = (extra = {}) =>
    black([
      'EveTurretSet',
      {
        name: 'Auto_200mm_T1',
        state: { uint: 1 },
        boundingSphere: [0, 1, 2, 3.1],
        bottomClipHeight: { float: -0.5 },
        locatorName: 'locator_Turret_',
        turretEffect: [
          'Tr2Effect',
          {
            name: 'turretEffect',
            effectFilePath: 'res:/graphics/effect/managed/space/turret/v5/quadv5.fx',
            constParameters: { size: 24, rows: [1, 2] },
            resources: [texture('AlbedoMap', 'a.dds'), texture('NormalMap', 'n.dds')],
          },
        ],
        geometryResPath: 'res:/dx9/model/turret/a.gr2',
        ...extra,
      },
    ]);

  it('reads the geometry, textures, base clip and locator prefix', () => {
    expect(parseTurretSet(turret())).toEqual({
      locator: 'locator_turret_',
      clip: -0.5,
      boundingSphere: [0, 1, 2, expect.closeTo(3.1, 5)],
      geometry: 'res:/dx9/model/turret/a.gr2',
      textures: [
        { name: 'AlbedoMap', resFilePath: 'a.dds' },
        { name: 'NormalMap', resFilePath: 'n.dds' },
      ],
    });
  });

  it('keeps what it read before a member it does not know', () => {
    const read = parseTurretSet(turret({ sysBoneHeight: { float: 1 } }));
    expect(read?.geometry).toBe('res:/dx9/model/turret/a.gr2');
  });

  it('is null for a set with no geometry', () => {
    expect(
      parseTurretSet(black(['EveTurretSet', { name: 'x', locatorName: 'locator_turret_' }]))
    ).toBeNull();
  });
});

describe('turretGraphics', () => {
  it('maps published modules whose graphic is a turret file', () => {
    const tables = {
      types: new Map([
        [486, { groupID: 55, graphicID: 1, published: true }],
        [487, { groupID: 55, graphicID: 1, published: false }],
        [488, { groupID: 25, graphicID: 1, published: true }],
        [489, { groupID: 55, graphicID: 2, published: true }],
        [490, { groupID: 55, published: true }],
      ]),
      groups: new Map([
        [55, { categoryID: 7 }],
        [25, { categoryID: 6 }],
      ]),
      graphics: new Map([
        [1, { graphicFile: 'res:/dx9/model/Turret/Projectile/Auto/S/Auto_200mm_T1.red' }],
        [2, { graphicFile: 'res:/dx9/model/ship/x.red' }],
      ]),
    };
    expect([...turretGraphics(tables)]).toEqual([
      [486, 'res:/dx9/model/turret/projectile/auto/s/auto_200mm_t1.red'],
    ]);
  });
});

describe('turretIndex', () => {
  it('numbers the built models and points each type at its model', () => {
    const files = new Map([
      [3, 'res:/b.red'],
      [1, 'res:/a.red'],
      [2, 'res:/a.red'],
      [4, 'res:/missing.red'],
    ]);
    const built = new Map([
      ['res:/a.red', { mesh: 'a' }],
      ['res:/b.red', { mesh: 'b' }],
    ]);
    expect(turretIndex(files, built)).toEqual({
      types: { 1: 0, 2: 0, 3: 1 },
      models: [{ mesh: 'a' }, { mesh: 'b' }],
    });
  });
});

describe('turretModelName', () => {
  it('tells apart models of the same name in different folders', () => {
    const small = turretModelName('res:/dx9/model/turret/hybrid/blast/s/blast_ion_t1.red');
    const large = turretModelName('res:/dx9/model/turret/hybrid/blast/l/Blast_Ion_T1.red');
    expect(small).toMatch(/^blast_ion_t1-[0-9a-f]{6}$/);
    expect(large).toMatch(/^Blast_Ion_T1-[0-9a-f]{6}$/);
    expect(small.slice(-6)).not.toBe(large.slice(-6));
  });
});
