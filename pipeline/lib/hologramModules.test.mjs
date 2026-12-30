import { describe, expect, it } from 'vitest';
import { DAMAGE_CLASSES, hullShape, moduleIndex, overlayLook, shieldLook } from './hologramModules.mjs';

const dogma = (effects, attributes = {}) => ({
  dogmaEffects: effects.map((effectID) => ({ effectID, isDefault: true })),
  dogmaAttributes: Object.entries(attributes).map(([id, value]) => ({
    attributeID: Number(id),
    value,
  })),
});

describe('moduleIndex', () => {
  const tables = {
    types: new Map([
      [434, { groupID: 46, published: true }],
      [10838, { groupID: 40, published: true }],
      [10839, { groupID: 40, published: false }],
      [47257, { groupID: 60, published: true }],
      [90000, { groupID: 60, published: true }],
      [2048, { groupID: 60, published: true }],
      [43555, { groupID: 1770, published: true }],
      [482, { groupID: 54, published: true }],
      [11578, { groupID: 330, published: true }],
      [11644, { groupID: 328, published: true }],
      [3536, { groupID: 325, published: true }],
      [49770, { groupID: 2018, published: true }],
      [447, { groupID: 52, published: true }],
    ]),
    dogma: new Map([
      [434, dogma([6731], { 73: 10000 })],
      [10838, dogma([4], { 73: 4000 })],
      [10839, dogma([4], { 73: 4000 })],
      [47257, dogma([7012], { 73: 10800 })],
      [90000, dogma([12916])],
      [2048, dogma([5])],
      [43555, dogma([6733], { 73: 60000 })],
      [482, dogma([67], { 73: 60000 })],
      [11578, dogma([980, 5261])],
      [11644, dogma([5231], { 73: 10000 })],
      [3536, dogma([6188], { 73: 5000 })],
      [49770, dogma([7166], { 73: 5000 })],
      [447, dogma([5934], { 73: 5000 })],
    ]),
  };

  it('sorts published modules into kinds by the effect that runs them', () => {
    const { kinds } = moduleIndex(tables);
    expect(kinds.propulsion).toEqual([434]);
    expect(kinds.shieldBooster).toEqual([10838]);
    expect(kinds.damageControl).toEqual([47257, 90000]);
    expect(kinds.commandBurst).toEqual([43555]);
    expect(kinds.mining).toEqual([482]);
    expect(kinds.cloak).toEqual([11578]);
    expect(kinds.armorHardener).toBeUndefined();
    expect(kinds.remoteRepair).toEqual([3536, 49770]);
    expect(kinds.electronicWarfare).toEqual([447]);
  });

  it('gives each its cycle in seconds and the look it plays', () => {
    const { cycles, looks } = moduleIndex(tables);
    expect(cycles).toEqual({
      447: 5,
      482: 60,
      3536: 5,
      10838: 4,
      43555: 60,
      47257: 10.8,
      49770: 5,
    });
    expect(looks).toEqual({
      447: 'warpScrambler',
      3536: 'remoteArmor',
      11578: 'cloakCovert',
      43555: 'burstShield',
      47257: 'damageControl',
      90000: 'vanguardControl',
    });
  });
});

const named = (values) => Object.entries(values).map(([name, value]) => ({ name, value }));

describe('shieldLook', () => {
  const damage = {
    shieldImpactParameters: named({
      ShieldFresnel: [1.25, 0, 0, 0],
      FullShieldColor: [0.5, 0.25, 1, 1],
      ShieldColorIntensity: [1, 24, 24, 32],
      ShieldLayer1Transform3D: [0.2, 0, 0, 9],
      ShieldLayer2Transform3D: [0.3, 0, 0, 8],
      ShieldLayer3Transform3D: [0.4, 0, 0, 7],
      ShieldHardeningCenter: [0, -5, 0, 0],
      ShieldHardeningTransform: [-1.5, -1.5, 0.25, 0.375],
      ShieldBoostingCenter: [0, -0.01, -0.01, 0],
      ShieldBoostingTransform: [-1, -3, 0.35, 0.65],
    }),
    shieldImpactTextures: [
      { name: 'Layer3DMap', resFilePath: 'res:/Shield.dds' },
      { name: 'LayerRadMap', resFilePath: 'res:/rad.dds' },
    ],
  };

  it('keeps what an unhurt ship shows', () => {
    const shield = shieldLook(damage);
    expect(shield.constants).toHaveLength(10);
    expect(shield.constants[1]).toEqual([0.5, 0.25, 1, 1]);
    expect(shield.maps).toEqual(['res:/shield.dds#volume-xyw', 'res:/rad.dds']);
  });

  it('names the armour fields too, as the strict reader stops at one it does not know', () => {
    expect(Object.keys(DAMAGE_CLASSES.EveSOFDataRaceDamage)).toEqual(
      expect.arrayContaining(['armorImpactParameters', 'armorImpactTextures'])
    );
  });

  it('gives nothing for a race whose damage lacks a map', () => {
    expect(shieldLook({ ...damage, shieldImpactTextures: [] })).toBeNull();
    expect(shieldLook(null)).toBeNull();
  });
});

describe('overlayLook', () => {
  const brightness = {
    class: 'Tr2CurveScalar',
    name: 'Brightness',
    keys: [
      { time: 0, value: 0, interpolation: 1 },
      { time: 10, value: 1, interpolation: 1 },
    ],
  };
  const fresnel = { class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [2, 5, 0, 0] };
  const effect = {
    effectFilePath: 'res:/graphics/effect/managed/space/spaceobject/v5/fx/fx3dv5.fx',
    parameters: [fresnel],
    constParameters: named({ BaseColor: [0.5, 0.7, 1, 1] }),
    resources: [
      { name: 'LayerAllMap', resourcePath: 'res:/noise.dds' },
      { name: 'LayerMaskMap', resourcePath: 'res:/ramp.dds' },
    ],
  };
  const bound = (sourceObject) => ({
    additiveEffects: [effect],
    curveSet: {
      curves: [brightness],
      bindings: [
        {
          sourceObject,
          sourceAttribute: 'currentValue',
          destinationObject: fresnel,
          destinationAttribute: 'value.y',
          scale: 5,
        },
      ],
    },
  });

  it('reads the added layers and what their curves drive', () => {
    const { length, layers } = overlayLook(bound(brightness));
    expect(length).toBe(10);
    expect(layers).toHaveLength(1);
    expect(layers[0].maps).toEqual(['res:/noise.dds#volume', 'res:/ramp.dds#alpha']);
    expect(layers[0].constants[8]).toEqual([0.5, 0.7, 1, 1]);
    expect(layers[0].curves).toEqual([
      { to: 0, column: 1, scale: 5, keys: [[[0, 0, 0, 0, 1], [10, 1, 0, 0, 1]]] },
    ]);
  });

  it('samples a curve made of others, with noise at its mean', () => {
    const made = {
      class: 'Tr2CurveScalarExpression',
      expression: 'input(0)*input(1)',
      inputs: [brightness, { class: 'TriPerlinCurve', offset: 0.5 }],
    };
    const [{ keys }] = overlayLook(bound(made)).layers[0].curves;
    expect(keys[0].map(([time, value]) => [time, value])).toEqual([[0, 0], [10, 1]]);
  });

  it('refuses a shader the viewer does not draw', () => {
    const other = { ...effect, effectFilePath: 'res:/other.fx' };
    expect(() => overlayLook({ additiveEffects: [other] })).toThrow('other.fx');
  });
});

describe('hullShape', () => {
  it('is the shape the hull file names', () => {
    expect(
      hullShape({
        impactEffectType: 1,
        boundingSphere: [0, 0, 0, 50],
        shapeEllipsoidCenter: [0, -12, 6],
        shapeEllipsoidRadius: [38, 48, 56],
      })
    ).toEqual([0, -12, 6, 38, 48, 56, 50]);
  });

  it('is laid around the hull box when the file names none', () => {
    const hull = { impactEffectType: 1, boundingSphere: [0, 0, 0, 5] };
    const shape = hullShape(hull, [[-1, 0, 0], [3, 2, 4]]);
    expect(shape.slice(0, 3)).toEqual([1, 1, 2]);
    expect(shape[3]).toBeCloseTo(2 * Math.sqrt(3), 3);
  });

  it('is nothing on a hull without a shield bubble', () => {
    expect(hullShape({ impactEffectType: 2, boundingSphere: [0, 0, 0, 5] }, [])).toBeNull();
  });
});
