import { describe, expect, it } from 'vitest';
import { firedEmitters, firedEntry } from './hologramPropagators.mjs';

const keys = (...pairs) => ({
  class: 'Tr2CurveScalar',
  keys: pairs.map(([time, value]) => ({ time, value, interpolation: 1 })),
});

function ship({ hides = true } = {}) {
  const emitter = {
    class: 'Tr2GpuUniqueEmitter',
    maxLifeTime: 2,
    sizes: [1, 2, 3],
    color1: [1, 1, 1, 1],
  };
  const propagator = {
    class: 'EveChildEffectPropagator',
    name: 'steam',
    display: false,
    propagationType: 1,
    locatorSetName: 'steam',
    replayAfterDelay: true,
    stopToClearDelay: 500,
    triggerSphereRadiusCurve: keys([0, 0], [5, 1]),
    effect: {
      class: 'EveChildInstanceContainer',
      source: {
        class: 'EveChildContainer',
        objects: [{ class: 'EveChildParticleSystem', particleEmitters: [emitter] }],
        curveSets: [
          {
            name: 'play_start',
            bindings: [
              {
                sourceObject: keys([0, 8], [3, 8]),
                sourceAttribute: 'currentValue',
                destinationObject: emitter,
                destinationAttribute: 'rate',
              },
            ],
          },
        ],
      },
    },
  };
  const set = (attribute, value) => ({
    class: 'Tr2ActionSetValue',
    destination: propagator,
    attribute,
    value,
  });
  const states = [
    { name: 'start', transitions: [{ name: 'on', condition: 'ShipSpeed()<=0' }] },
    {
      name: 'on',
      actions: [set('display', '1'), set('trigger', '1')],
      transitions: [{ name: 'wait', condition: 'StateTime()>8' }],
    },
    {
      name: 'wait',
      actions: hides ? [set('display', '0')] : [],
      transitions: [{ name: 'on', condition: 'StateTime()>300' }],
    },
  ];
  return {
    class: 'EveChildContainer',
    objects: [propagator],
    controllers: [{ stateMachines: [{ startState: states[0], states }] }],
  };
}

const locators = [30, 90].map((x) => ({ position: [x, 0, 0], rotation: [0, 0, 0, 1] }));
const picks = { locatorSets: [{ name: 'steam', locators }], radius: 100 };

describe('firedEmitters', () => {
  it('fires each locator as the sphere reaches it, round the idle cycle of states', () => {
    const fired = firedEmitters(ship(), picks);
    expect(fired.map(({ frame }) => frame[12])).toEqual([30, 90]);
    expect(fired.map(({ period }) => period)).toEqual([308, 308]);
    expect(fired[0].fired).toBeCloseTo(1.5, 1);
    expect(fired[1].fired).toBeCloseTo(4.5, 1);
  });

  it('cuts a burst off where its state hides it', () => {
    const late = firedEmitters(ship(), { ...picks, radius: 1000 / 11 })[1];
    expect(late.length).toBeCloseTo(3, 1);
    const hidden = firedEmitters(ship(), picks)[1];
    expect(hidden.fired + hidden.length).toBeLessThanOrEqual(8);
  });

  it('spreads over its own locators to twice the farthest, and clears them as its curve ends', () => {
    const own = ship();
    Object.assign(own.objects[0], { propagationType: undefined, localLocators: { locators } });
    expect(firedEmitters(own, picks).map(({ frame }) => frame[12])).toEqual([30, 90]);
    Object.assign(own.objects[0], { replayAfterDelay: false });
    const [first] = firedEmitters(own, picks);
    expect(first.fired + first.length).toBeLessThanOrEqual(5);
  });

  it('draws nothing from a propagator no idle state triggers', () => {
    const quiet = ship();
    quiet.controllers = [];
    expect(firedEmitters(quiet, picks)).toEqual([]);
  });
});

describe('firedEntry', () => {
  it('writes each burst as an emitter gated by its own start', () => {
    const [made] = firedEntry(firedEmitters(ship(), picks));
    expect(made).toMatchObject({ kind: 'gpu', rate: 8, slots: 16 });
    expect(made.start).toBeCloseTo(1.5, 1);
    expect(made.burst).toHaveLength(10);
    expect(made.burst[0]).toBe(308);
  });
});
