import { describe, expect, it } from 'vitest';
import { launcherMissiles, missileLook } from './hologramMissiles.mjs';

const dogma = (values) => ({
  dogmaAttributes: Object.entries(values).map(([id, value]) => ({ attributeID: Number(id), value })),
});

describe('launcherMissiles', () => {
  const type = (groupID, published = true) => ({ groupID, published });
  const tables = {
    types: new Map([
      [1, type(508)],
      [2, type(4807)],
      [3, type(74)],
      [10, type(89)],
      [11, type(89)],
      [12, type(89)],
      [13, type(89, false)],
      [20, type(4808)],
    ]),
    dogma: new Map([
      [1, dogma({ 604: 657, 606: 89 })],
      [2, dogma({ 604: 4808 })],
      [3, dogma({ 604: 89 })],
      [10, dogma({ 37: 1800 })],
      [11, dogma({ 37: 1800 })],
      [12, dogma({ 37: 2700 })],
      [13, dogma({ 37: 9 })],
      [20, dogma({ 37: 2000 })],
    ]),
  };
  const POD = 'res:/dx9/model/turret/launcher/breacherlight/breacherlight';

  it('takes the missile of the charge a launcher holds, at the usual speed of its kind', () => {
    const launchers = new Map([
      [1, 'torpedo_t1.red'],
      [2, `${POD}_t1.red`],
      [3, 'gun.red'],
    ]);
    expect(Object.fromEntries(launcherMissiles(tables, launchers))).toEqual({
      'torpedo_t1.red': {
        file: 'res:/dx9/model/turret/launcher/torpedo/torpedo_missile.black',
        speed: 1800,
      },
      [`${POD}_t1.red`]: { file: `${POD}_missile.black`, speed: 2000 },
    });
  });
});

describe('missileLook', () => {
  const map = (name) => ({ name, resourcePath: `res:/FX/${name}.dds` });
  const emitter = { inheritVelocity: 0, emissionDensity: 0.5, colorMidpoint: 0.75, drag: 1, textureIndex: 3 };
  const missile = (change = {}) => ({
    warheads: [
      {
        warheadLength: 8,
        warheadRadius: 1,
        durationEjectPhase: 0.3,
        startEjectVelocity: 250,
        mesh: { opaqueAreas: [{ effect: { resources: [map('DiffuseMap')] } }] },
        spriteSet: {
          sprites: [{ position: [0, 0, -1], color: [1, 0.5, 0, 1], minScale: 1, maxScale: 2 }],
          effect: { resources: [map('DiffuseMap'), map('NoiseMap')] },
        },
        particleEmitters: [emitter],
        ...change,
      },
    ],
  });
  const firing = { stretch: [{}, {}], firingDelay2: 0.25 };

  it('reads the flight, the lights, the trails and one delay a muzzle', () => {
    const look = missileLook(missile(), firing, 1800);
    expect(look.maps).toHaveLength(5);
    expect(look.stretches).toEqual([{ delay: 0 }, { delay: 0.25 }]);
    expect(look.missile).toMatchObject({
      speed: 1800,
      length: 8,
      eject: [0.3, 250],
      lights: [{ at: [0, 0, -1], color: [1, 0.5, 0], scale: [1, 2] }],
      trails: [{ density: 0.5, bend: 2, drag: 1, tile: 3 }],
    });
  });

  it('refuses a missile with a part the viewer does not draw', () => {
    const inheriting = missile({ particleEmitters: [{ ...emitter, inheritVelocity: 1 }] });
    expect(() => missileLook(inheriting, firing, 1)).toThrow('trail');
    expect(() => missileLook(missile({ particleEmitters: [{ unread: true }] }), firing, 1)).toThrow('part');
    expect(() => missileLook(missile(), { stretch: [] }, 1)).toThrow('muzzle');
    expect(() => missileLook({ warheads: [] }, firing, 1)).toThrow('read');
  });
});
