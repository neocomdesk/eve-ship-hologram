import { describe, expect, it } from 'vitest';
import { beamDraws, brightened } from './hologramBeams.mjs';
import { floatPeak } from './hologramFloatTexture.mjs';

const UBER = 'res:/graphics/effect/managed/space/specialfx/ubershadertwosided.fx';
const child = (name) => ({
  class: 'EveChildMesh',
  name,
  scaling: [2, 2, 2],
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
          parameters: [{ class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [0.3, 1, 0, 0] }],
          constParameters: [],
          resources: ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'].map((name) => ({
            name,
            resourcePath: `res:/${name}.dds`,
          })),
        },
      },
    ],
  },
});

function effect() {
  const [sourceObject, stretchObject] = [child('muzzle'), child('span')];
  const curve = { class: 'Tr2CurveScalar', keys: [[0, 0], [1, 1], [2, 1], [3, 0]].map(([time, value]) => ({ time, value, interpolation: 1 })) };
  const camera = { class: 'EveCameraFxAttributes' };
  const [fresnel] = stretchObject.mesh.additiveAreas[0].effect.parameters;
  return {
    stretch: [
      {
        class: 'EveStretch3',
        sourceObject,
        stretchObject,
        destObject: null,
        length: { class: 'TriFloat', value: 0 },
        curveSets: [
          {
            class: 'TriCurveSet',
            name: 'Firing_CS',
            ranges: [
              { name: 'idle_2_firing', startTime: 0, endTime: 1 },
              { name: 'firing_2_idle', startTime: 2, endTime: 3 },
            ],
            curves: [curve],
            bindings: [
              { sourceObject: curve, sourceAttribute: 'currentValue', destinationObject: fresnel, destinationAttribute: 'value.y' },
              { sourceObject: camera, sourceAttribute: 'distance', destinationObject: sourceObject, destinationAttribute: 'scaling.x' },
            ],
          },
        ],
      },
    ],
  };
}

describe('beamDraws', () => {
  it('leaves an effect of another kind alone', () => {
    expect(beamDraws({ stretch: [{ class: 'EveStretch2' }] })).toBeNull();
    expect(beamDraws({ stretch: [] })).toBeNull();
  });

  it('samples opening and closing, and puts each part at its place', () => {
    const { phases, times, layers, stretches } = beamDraws(effect());
    expect(phases).toEqual({ start: [0, 1], stop: [2, 3] });
    expect([times[0], times.at(-1)]).toEqual([0, 3]);
    expect(stretches).toBe(1);
    expect(layers.map(({ place }) => place)).toEqual([[0, 0], [0, 1]]);
    const [muzzle] = layers;
    expect(muzzle.samples).toHaveLength(times.length * 3);
    expect(muzzle.samples[times.length].frame[0]).toBeGreaterThan(muzzle.samples[0].frame[0] * 10);
  });
});

describe('a texture brighter than one', () => {
  it('gives its peak to the layers that use it', () => {
    const dds = Buffer.alloc(128 + 32);
    dds.write('DDS ', 0, 'latin1');
    dds.writeUInt32LE(1, 12);
    dds.writeUInt32LE(2, 16);
    dds.writeUInt32LE(116, 84);
    dds.writeFloatLE(4, 128);
    dds.writeFloatLE(9, 128 + 12);
    expect(floatPeak(dds)).toBe(4);
    const draws = { layers: [{ samples: [{ maps: ['a', 'b'], color: [1, 2, 3] }, null] }] };
    expect(brightened(draws, new Map([['a', 4]])).layers[0].samples).toEqual([
      { maps: ['a', 'b'], color: [4, 8, 12] },
      null,
    ]);
  });
});
