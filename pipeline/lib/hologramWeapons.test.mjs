import { describe, expect, it } from 'vitest';
import { skeletonPoses } from './hologramSpins.mjs';
import {
  firingCycles,
  firingLook,
  floatRow,
  isGun,
  moduleKinds,
  rigPlacings,
  weaponRig,
} from './hologramWeapons.mjs';

const parameter = (name, value) => ({ class: 'Tr2Vector4Parameter', name, value });
const RESOURCES = ['CloudMap', 'FalloffMap', 'NoiseMap'].map((name) => ({
  name,
  resourcePath: `res:/FX/${name}.dds`,
}));
const curve = (...keys) => ({
  class: 'Tr2CurveScalar',
  keys: keys.map(([time, value]) => ({ time, value, interpolation: 1 })),
});
const laser = (loop, more = {}) => ({
  effect: {
    effectFilePath: 'res:/graphics/effect/managed/space/turret/laser.fx',
    parameters: [parameter('Intensity', [2, 0, 0, 0]), parameter('Color', [1, 0.5, 0, 1])],
    resources: RESOURCES,
  },
  quadCount: 4,
  loop,
  ...more,
});

describe('firingLook', () => {
  it('reads the constants, maps and delays of each stretch', () => {
    const look = firingLook({ stretch: [laser(), laser()], firingDelay2: 0.25 });
    expect(look).toMatchObject({ kind: 'laser', loops: false });
    expect(look.maps).toEqual(['res:/fx/cloudmap.dds', 'res:/fx/falloffmap.dds', 'res:/fx/noisemap.dds']);
    expect(look.stretches.map(({ delay }) => delay)).toEqual([0, 0.25]);
    expect(look.stretches[0].constants[0]).toEqual([2, 0, 0, 0]);
    expect(look.stretches[0].constants.at(-1)).toEqual([1, 0.5, 0, 1]);
  });

  it('keeps a curve that drives another stretch, and the muzzle light', () => {
    const other = laser(undefined, {
      sourceLight: { class: 'Tr2PointLight', radius: 30, brightness: 2, noiseAmplitude: 1 },
    });
    const bind = (destinationObject, destinationAttribute, scale) => ({
      sourceObject: curve([0, 1], [2, 0]),
      sourceAttribute: 'currentValue',
      destinationObject,
      destinationAttribute,
      scale,
    });
    const first = laser();
    first.loop = {
      bindings: [
        bind(first.effect.parameters[0], 'value.x', 6),
        bind(other.effect.parameters[0], 'value.x', 6),
        bind(other.sourceLight, 'brightness', 3),
        bind({ name: 'elsewhere' }, 'value.x', 1),
      ],
    };
    const { stretches } = firingLook({ stretch: [first, other] });
    const keys = [[[0, 1, 0, 0, 1], [2, 0, 0, 0, 1]]];
    expect(stretches[0].curves).toEqual([
      { to: 0, column: 0, scale: 6, keys },
      { to: 0, column: 0, scale: 6, keys, at: 1 },
      { to: 'brightness', scale: 3, keys, at: 1 },
    ]);
    expect(stretches[1].light).toMatchObject({ radius: 30, brightness: 2, noise: [1, 0, 0] });
  });

  it('keeps the alpha of the precursor cloud, which its beam is drawn with', () => {
    const atomic = laser();
    atomic.effect = { ...atomic.effect, effectFilePath: 'res:/atomic.fx' };
    expect(firingLook({ stretch: [atomic], isLoopFiring: true })).toMatchObject({
      kind: 'atomic',
      loops: true,
      maps: ['res:/fx/cloudmap.dds#alpha', 'res:/fx/falloffmap.dds', 'res:/fx/noisemap.dds'],
    });
  });

  it('refuses an effect the viewer does not draw', () => {
    const strange = laser();
    strange.effect = { ...strange.effect, effectFilePath: 'res:/jove.fx' };
    expect(firingLook({ stretch: [strange] })).toBeNull();
    expect(firingLook({ stretch: [laser(), strange] })).toBeNull();
    expect(firingLook({ stretch: [] })).toBeNull();
    expect(firingLook({ stretch: [laser(undefined, { effect: { ...laser().effect, resources: [] } })] })).toBeNull();
  });
});

describe('floatRow', () => {
  const dds = (values, format = 114, height = 1) => {
    const bytes = Buffer.alloc(128 + values.length * 4);
    bytes.write('DDS ');
    bytes.writeUInt32LE(height, 12);
    bytes.writeUInt32LE(values.length, 16);
    bytes.writeUInt32LE(format, 84);
    values.forEach((value, i) => bytes.writeFloatLE(value, 128 + i * 4));
    return bytes;
  };

  it('keeps a falloff brighter than white, which an image cannot hold', () => {
    expect(floatRow(dds([0, 102.54401, 0.00031]))).toEqual([0, 102.5, 0.00031]);
  });

  it('leaves an ordinary texture to the converter, and refuses another shape', () => {
    expect(floatRow(dds([1], 0x31545844))).toBeNull();
    expect(() => floatRow(dds([1, 2], 114, 2))).toThrow('one row');
  });
});

const bone = (name, parent, position) => ({
  name,
  parent,
  orientation: [0, 0, 0, 1],
  position,
  scaleShear: [1, 0, 0, 0, 1, 0, 0, 0, 1],
});

describe('weaponRig', () => {
  const bones = [
    bone('Root', -1, [0, 0, 0]),
    bone('Sys_Rotation_Arm', 0, [0, 1, 0]),
    bone('Unused', 0, [9, 9, 9]),
    bone('Sys_Pitch_Barrel', 1, [0, 1, 0]),
    bone('Pos_Fire01', 3, [0, 0, 2]),
  ];
  const still = { duration: 1, tracks: new Map() };
  const rig = () =>
    weaponRig({
      bones,
      bindings: ['Sys_Rotation_Arm', 'Sys_Pitch_Barrel'],
      vertices: [0, 0, 1],
      posesOf: (base) => skeletonPoses({ bones, base, sized: true }),
      active: still,
      fires: [still],
    });

  it('keeps the bones that carry vertices or a muzzle, with their part in aiming', () => {
    const { bones: kept, muzzles, vertices } = rig();
    expect(kept).toEqual([
      [-1, 0, 1],
      [0, 1, 1],
      [1, 3, 1],
      [2, 0, 1],
    ]);
    expect(muzzles).toEqual([3]);
    expect(vertices).toEqual([1, 2, 2, 1]);
  });

  it('leaves the turret where it stands when the clip does not move', () => {
    const made = rig();
    for (const { rotation, position } of rigPlacings(made, made.active, 0)) {
      rotation.forEach((value, i) => expect(value).toBeCloseTo([0, 0, 0, 1][i]));
      position.forEach((value) => expect(value).toBeCloseTo(0));
    }
  });

  it('refuses a turret without a muzzle', () => {
    expect(() =>
      weaponRig({ bones: bones.slice(0, 4), bindings: [], vertices: [], posesOf: null, active: still, fires: [] })
    ).toThrow('no muzzle');
  });
});

describe('module tables', () => {
  const types = new Map([
    [1, { groupID: 53, published: true }],
    [2, { groupID: 46, published: true }],
    [3, { groupID: 46, published: false }],
    [4, { groupID: 507, published: true }],
  ]);
  const rate = (value) => ({ dogmaAttributes: [{ attributeID: 51, value }] });
  const dogma = new Map([
    [1, rate(3500)],
    [4, rate(1000)],
  ]);

  it('lists the cycle of each gun in seconds, and the published propulsion modules', () => {
    expect(isGun({ types }, 1)).toBe(true);
    expect(isGun({ types }, 4)).toBe(false);
    expect(firingCycles({ types, dogma }, [1, 4])).toEqual({ 1: 3.5 });
    expect(moduleKinds({ types })).toEqual({ propulsion: [2] });
  });
});
