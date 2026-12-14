import { describe, expect, it } from 'vitest';
import { particleKind, surveyEffect } from './hologramParticles.mjs';

const scalar = (...points) => ({
  class: 'Tr2CurveScalar',
  keys: points.map(([time, value]) => ({
    time,
    value,
    leftTangent: 0,
    rightTangent: 0,
    interpolation: 1,
  })),
});
const bind = (sourceObject, destinationObject, destinationAttribute = 'rate') => ({
  class: 'TriValueBinding',
  sourceObject,
  destinationObject,
  destinationAttribute,
});
const emitter = (rate) => ({ class: 'Tr2DynamicEmitter', rate });
const system = (name, ...particleEmitters) => ({
  class: 'EveChildParticleSystem',
  name,
  particleEmitters,
});
const area = (...paths) => ({
  transparentAreas: [
    {
      effect: {
        effectFilePath: 'res:/graphics/effect/managed/space/specialfx/particles/motionvector.fx',
        resources: paths.map((resourcePath) => ({ name: 'TextureMap', resourcePath })),
      },
    },
  ],
});

describe('surveyEffect', () => {
  it('takes the rate a curve settles on at rest, and keys a system to warp when warp raises it', () => {
    const steam = emitter(0);
    const jet = emitter(0);
    const loose = emitter(3);
    const ramp = scalar([0, 0], [2, 5]);
    const warpOnly = scalar([0, 0], [10, 0], [11, 20], [20, 20]);
    const shipStandard = {
      class: 'TriCurveSet',
      name: 'ShipStandard',
      playOnLoad: false,
      ranges: [
        { name: 'NormalLoop', startTime: 0, endTime: 10 },
        { name: 'Warp', startTime: 10, endTime: 20, looped: true },
      ],
      bindings: [bind(warpOnly, jet)],
    };
    const root = {
      class: 'EveChildContainer',
      objects: [
        system('steam', steam),
        system('jet', jet),
        system('loose', loose),
        { class: 'EveChildContainer', display: false, objects: [system('hidden', emitter(9))] },
      ],
      curveSets: [
        { class: 'TriCurveSet', name: 'start', bindings: [bind(ramp, steam)] },
        shipStandard,
      ],
    };
    const rows = surveyEffect(root, {
      played: [
        { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'NormalLoop' },
      ],
      warpPlayed: [
        { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'Warp' },
      ],
    });
    expect(rows.map(({ name, state, rates, warp }) => ({ name, state, rates, warp }))).toEqual([
      { name: 'steam', state: 'steady', rates: [5], warp: null },
      { name: 'jet', state: 'off', rates: [0], warp: 'ShipStandard emits in warp' },
      { name: 'loose', state: 'unsteered', rates: [3], warp: null },
      { name: 'hidden', state: 'hidden', rates: [9], warp: null },
    ]);
  });

  it('reads a looped range as bursts', () => {
    const puff = emitter(0);
    const root = {
      class: 'EveChildContainer',
      objects: [system('puff', puff)],
      curveSets: [
        {
          class: 'TriCurveSet',
          name: 'loop',
          playOnLoad: false,
          ranges: [{ name: 'on', startTime: 0, endTime: 4, looped: true }],
          bindings: [bind(scalar([0, 0], [1, 4], [2, 0]), puff)],
        },
      ],
    };
    const played = [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'loop', rangeName: 'on' }];
    expect(surveyEffect(root, { played })[0]).toMatchObject({ state: 'bursts', rates: [[0, 4]] });
  });

  it('keeps the stored rate when its set is not played, applies rest set-values, and marks what warp stops', () => {
    const idle = emitter(2);
    const vent = emitter(0);
    const docked = {
      class: 'EveChildContainer',
      name: 'Docked',
      objects: [system('d', emitter(5))],
    };
    const ship = {
      class: 'TriCurveSet',
      name: 'ShipStandard',
      playOnLoad: false,
      ranges: [
        { name: 'NormalLoop', startTime: 0, endTime: 8 },
        { name: 'Warp', startTime: 10, endTime: 20, looped: true },
      ],
      bindings: [bind(scalar([0, 3], [8, 3], [10, 0], [20, 0]), vent)],
    };
    const root = {
      class: 'EveChildContainer',
      objects: [system('idle', idle), system('vent', vent), docked],
      curveSets: [
        {
          class: 'TriCurveSet',
          name: 'unplayed',
          playOnLoad: false,
          bindings: [bind(scalar([0, 0]), idle)],
        },
        ship,
      ],
      controllers: [
        {
          class: 'Tr2Controller',
          stateMachines: [
            {
              states: [
                {
                  name: 'Undocked',
                  actions: [
                    {
                      class: 'Tr2ActionSetValue',
                      path: 'Owner.objects["Docked"]',
                      attribute: 'display',
                      value: '0',
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const rows = surveyEffect(root, {
      played: [
        { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'NormalLoop' },
      ],
      warpPlayed: [
        { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'Warp' },
      ],
    });
    expect(rows.map(({ name, state, warpOff }) => ({ name, state, warpOff }))).toEqual([
      { name: 'idle', state: 'unsteered', warpOff: null },
      { name: 'vent', state: 'steady', warpOff: 'ShipStandard stops in warp' },
      { name: 'd', state: 'hidden', warpOff: null },
    ]);
  });
});

describe('particleKind', () => {
  it('goes by texture before name, and by name when there is no texture', () => {
    const flame = { mesh: area('res:/texture/fx/motionparticles/fire/flame_04a.dds') };
    const smoke = { mesh: area('res:/texture/fx/motionparticles/smoke/smoke_05a.dds') };
    expect(particleKind(flame, ['Smoke']).kind).toBe('flame');
    expect(particleKind(smoke, ['Fire']).kind).toBe('fog');
    expect(particleKind({}, ['Cooling_Steam_GPU']).kind).toBe('fog');
    expect(particleKind({}, ['sparks']).kind).toBe('other');
  });
});
