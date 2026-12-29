import { describe, expect, it } from 'vitest';
import { readMesh } from '../mesh.mjs';

const struct = (fields) => new Map(Object.entries(fields));
const number = (value) => [value];

function gr2(groups, vertices) {
  const indices = groups.flatMap((_, g) => [g * 3, g * 3 + 1, g * 3 + 2]);
  return struct({
    Meshes: [
      struct({
        PrimaryTopology: struct({
          Groups: groups.map((_, g) => struct({ TriFirst: number(g), TriCount: number(1) })),
          Indices: [],
          Indices16: indices.map((index) => struct({ Int16: number(index) })),
        }),
        PrimaryVertexData: struct({ Vertices: vertices.map((fields) => struct(fields)) }),
      }),
    ],
  });
}

describe('readMesh', () => {
  it('splits groups by the normal map of the last area that covers them', () => {
    const file = gr2(
      [0, 1],
      Array.from({ length: 3 }, (_, i) => ({
        Position: [i, 0, 0],
        Normal: [0, 0, 1],
        TextureCoordinates0: [0, 0],
      }))
    );
    const hull = {
      boundingSphere: [0, 0, 0, 10],
      opaqueAreas: [
        { index: 0, count: 2, textures: [{ name: 'NormalMap', resFilePath: 'res:/A_N.dds' }] },
        { index: 1, textures: [{ name: 'NormalMap', resFilePath: 'res:/B_N.dds' }] },
      ],
    };
    const mesh = readMesh(file, hull);
    expect([...mesh.parts.keys()]).toEqual(['res:/a_n.dds', 'res:/b_n.dds']);
    expect(mesh.parts.get('res:/a_n.dds')).toEqual([[0, 1, 2]]);
    expect(mesh.size).toBe(10);
  });

  it('takes the normal from the tangent frame when the vertex has none', () => {
    const file = gr2(
      [0],
      [{ Position: [0, 0, 0], Tangent: [0, 0.75, 0.25, 0.5], TextureCoordinates0: [0, 0] }]
    );
    const hull = {
      boundingSphere: [0, 0, 0, 1],
      opaqueAreas: [{ textures: [{ name: 'NormalMap', resFilePath: 'res:/a.dds' }] }],
    };
    const [x, y, z] = readMesh(file, hull).vertices[0].normal;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
  });

  it('builds a decal area only where no other area covers the group', () => {
    const file = gr2(
      [0, 1, 2],
      Array.from({ length: 3 }, (_, i) => ({
        Position: [i, 0, 0],
        Normal: [0, 0, 1],
        TextureCoordinates0: [0, 0],
      }))
    );
    const textures = (name) => [{ name: 'NormalMap', resFilePath: name }];
    const hull = {
      boundingSphere: [0, 0, 0, 1],
      opaqueAreas: [{ index: 0, textures: textures('res:/a_n.dds') }],
      decalAreas: [
        { index: 0, count: 2, shader: 'quad/quadv5.fx', textures: textures('res:/b_n.dds') },
        { index: 2, shader: 'quad/quadwreckv5.fx', textures: textures('res:/c_n.dds') },
      ],
    };
    const mesh = readMesh(file, hull);
    expect(mesh.parts.get('res:/a_n.dds')).toEqual([[0, 1, 2]]);
    expect(mesh.parts.get('res:/b_n.dds')).toEqual([[3, 4, 5]]);
    expect(mesh.parts.size).toBe(2);
  });
});
