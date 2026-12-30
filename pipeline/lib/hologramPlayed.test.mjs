import { describe, expect, it } from 'vitest';
import { playedDraws, playedEntry, playSet } from './hologramPlayed.mjs';

const UBER = 'res:/graphics/effect/managed/space/specialfx/ubershadertwosided.fx';
const line = (...keys) => ({
  class: 'Tr2CurveScalar',
  keys: keys.map(([time, value]) => ({ time, value, interpolation: 1 })),
});

function burst() {
  const fresnel = { class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [0.3, 0, 0, 0] };
  const cone = {
    class: 'EveChildMesh',
    name: 'cone',
    scaling: [1, 1, 1],
    mesh: {
      class: 'Tr2Mesh',
      geometryResPath: 'cone.gr2',
      additiveAreas: [
        {
          class: 'Tr2MeshArea',
          index: 0,
          count: 1,
          effect: {
            class: 'Tr2Effect',
            effectFilePath: UBER,
            parameters: [fresnel],
            constParameters: [],
            resources: ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'].map((name) => ({
              name,
              resourcePath: `res:/${name}.dds`,
            })),
          },
        },
      ],
    },
  };
  const scaler = { class: 'EveChildContainer', scaling: [1, 1, 1], objects: [cone] };
  const bind = (sourceObject, destinationObject, destinationAttribute) => ({
    class: 'TriValueBinding',
    sourceObject,
    sourceAttribute: 'currentValue',
    destinationObject,
    destinationAttribute,
  });
  return {
    class: 'EveEffectRoot2',
    effectChildren: [scaler],
    curveSets: [
      {
        name: 'play_start',
        curves: [],
        bindings: [
          bind(line([0, 1], [2, 3]), scaler, 'scaling'),
          bind(line([0, 0], [1, 1], [2, 0]), fresnel, 'value.y'),
        ],
      },
    ],
  };
}

const mesh = {
  vertices: [0, 1, 2].map((x) => ({ position: [x, 0, 0], normal: [0, 0, 1], uv: [0, 0] })),
  indices: [0, 1, 2],
  groups: [[0, 1]],
};
const files = new Map(
  ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'].flatMap((name) => [
    [`res:/${name}.dds`, name],
    [`res:/${name}.dds#alpha`, name],
  ])
);

describe('a played effect', () => {
  it('samples what its curves move and keeps the rest once', () => {
    const { set, length } = playSet(burst());
    expect(length).toBe(2);
    const played = playedDraws(burst(), 1);
    expect(set.name).toBe('play_start');
    expect(played.times).toEqual([0, 1, 2]);
    expect(played.layers).toHaveLength(1);
    const entry = playedEntry(played, new Map([['cone.gr2', mesh]]), files);
    const [layer] = entry.layers;
    expect(entry.length).toBe(2);
    expect(entry.times).toEqual([0, 1, 2]);
    expect(layer.frame[0]).toBe(2);
    expect(layer.moves.fresnel.map((row) => row[1])).toEqual([0, 1, 0]);
    expect(layer.moves.color).toBeUndefined();
  });

  it('refuses an effect with nothing to play', () => {
    expect(() => playSet({ class: 'EveEffectRoot2', curveSets: [] })).toThrow('plays no curves');
  });
});
