import { describe, expect, it } from 'vitest';
import { packEffects } from '../../src/effects.ts';
import { effectDraws, effectEntry, restEffect, SHADERS } from './hologramEffects.mjs';

const key = (time, value) => ({ time, value, interpolation: 1 });
const curve = (...keys) => ({ class: 'Tr2CurveScalar', keys });
const bind = (sourceObject, destinationObject, destinationAttribute, scale = 1) => ({
  sourceObject,
  sourceAttribute: 'currentValue',
  destinationObject,
  destinationAttribute,
  scale,
});
const PLAY = [
  { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'NormalLoop' },
];

function thruster({
  looped = true,
  size = curve(key(0, 0.5), key(4, 0.5), key(6, 1), key(10, 0.5)),
} = {}) {
  const fresnel = { class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [1, 0.6, 0, 0] };
  const area = (parameters) => ({
    index: 0,
    count: 1,
    effect: {
      effectFilePath: `${SHADERS}ubershader.fx`,
      options: [['DIFFUSE_MAP_COUNT', 'ONE']],
      parameters,
      resources: [
        { name: 'DiffuseMap1', resourcePath: 'res:/a.dds' },
        { name: 'MaskMap', resourcePath: 'res:/m.dds' },
      ],
    },
  });
  const mesh = {
    class: 'EveChildMesh',
    scaling: [9, 15, 9],
    mesh: { geometryResPath: 'res:/t.gr2', additiveAreas: [area([fresnel]), area([])] },
  };
  const root = {
    class: 'EveChildContainer',
    objects: [mesh],
    curveSets: [
      {
        name: 'ShipStandard',
        playOnLoad: false,
        ranges: [{ name: 'NormalLoop', startTime: 0, endTime: 10, looped }],
        bindings: [
          bind(size, mesh, 'scaling.y', 30),
          bind(curve(key(0, 0.3), key(4, 0.3), key(6, 0.6), key(10, 0.3)), fresnel, 'value.y', 2),
        ],
      },
    ],
  };
  restEffect(root, PLAY);
  return effectDraws(root).layers;
}

describe('a mesh whose size a looped curve drives', () => {
  it('carries its size against rest and its brightness over the loop', () => {
    const [lit, plain] = thruster();
    expect(lit.pulse.length).toBe(10);
    const at = (rows, time) => rows.find(([when]) => when === time);
    expect(at(lit.pulse.rows, 0)).toEqual([0, 1, 1, 1, 1, 0.6, 0]);
    expect(at(lit.pulse.rows, 6)).toEqual([6, 1, 2, 1, 1, 1.2, 0]);
    expect(at(lit.pulse.rows, 5).slice(1, 4)).toEqual([1, 1.5, 1]);
    expect(at(plain.pulse.rows, 6)).toEqual([6, 1, 2, 1, ...plain.fresnel]);
  });

  it('stays still where the range plays once, or its size holds', () => {
    expect(thruster({ looped: false }).every((layer) => !('pulse' in layer))).toBe(true);
    const still = thruster({ size: curve(key(0, 0.5), key(10, 0.5)) });
    expect(still.every((layer) => !('pulse' in layer))).toBe(true);
  });

  it('writes a pulse the viewer reads', () => {
    const draws = { layers: thruster(), flares: [] };
    const meshes = new Map([
      [
        'res:/t.gr2',
        {
          vertices: [0, 1, 2].map((x) => ({ position: [x, 0, 0], normal: [0, 1, 0], uv: [0, 0] })),
          indices: [0, 1, 2],
          groups: [[0, 1]],
        },
      ],
    ]);
    const files = new Map([
      ['res:/a.dds', 'a'],
      ['res:/m.dds', 'm'],
    ]);
    const { entry } = effectEntry(draws, meshes, files, [0, 0, 0], 1);
    const [layer] = packEffects([entry]).layers;
    expect(layer.pulse.rows[0]).toHaveLength(7);
  });
});
