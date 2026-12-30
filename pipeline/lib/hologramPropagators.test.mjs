import { describe, expect, it } from 'vitest';
import { playsFor, restActions } from './hologramEffects.mjs';
import {
  eventEmitters,
  firedEmitters,
  firedEntry,
  ONCE,
  revealedEmitters,
  standingEmitters,
} from './hologramPropagators.mjs';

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

describe('standingEmitters', () => {
  const looping = (over = {}) => {
    const root = ship();
    const [propagator] = root.objects;
    Object.assign(propagator, { display: true, ...over });
    const trigger = { ...keys([0, 0], [2, 0], [2, 1], [3, 1], [3, 0], [9, 0]), extrapolationAfter: 1 };
    trigger.keys.push({ time: 9, value: 1, interpolation: 1 }, { time: 10, value: 1 });
    const bindings = [
      { sourceObject: trigger, destinationObject: propagator, destinationAttribute: 'trigger' },
    ];
    return { ...root, controllers: [], curveSets: [{ name: 'fx', bindings }] };
  };

  it('fires as each pulse of a trigger that cycles ends, until the next clears it', () => {
    const fired = standingEmitters(looping(), picks);
    expect(new Set(fired.map(({ period }) => period))).toEqual(new Set([10]));
    expect(fired.map((burst) => Math.round(burst.fired * 2) / 2)).toEqual([4.5, 7.5, 11.5]);
    expect(Math.max(...fired.map((burst) => burst.length))).toBeLessThanOrEqual(5);
  });

  it('leaves out a trigger that plays once, and a set nothing plays', () => {
    const once = looping();
    once.curveSets[0].bindings[0].sourceObject.extrapolationAfter = 0;
    expect(standingEmitters(once, picks)).toEqual([]);
    const idle = looping();
    idle.curveSets[0].playOnLoad = false;
    expect(standingEmitters(idle, picks)).toEqual([]);
  });

  it('leaves out a propagator that is hidden at rest', () => {
    expect(standingEmitters(looping({ display: false }), picks)).toEqual([]);
  });

  it('fires every locator at once where the propagator says so', () => {
    const fired = standingEmitters(looping({ triggerMethood: 2 }), picks);
    expect(fired.map((burst) => Math.round(burst.fired))).toEqual([3, 3, 10, 10]);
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

describe('eventEmitters', () => {
  const sieged = (looped) => {
    const hull = ship();
    const [propagator] = hull.objects;
    propagator.display = true;
    hull.controllers = [];
    hull.curveSets = [
      {
        name: 'ShipStandard',
        playOnLoad: false,
        ranges: [{ name: 'SiegeLoop', startTime: 10, endTime: 30, looped }],
        curves: [],
        bindings: [
          {
            sourceObject: keys([0, 0], [11, 1], [12, 0]),
            sourceAttribute: 'currentValue',
            destinationObject: propagator,
            destinationAttribute: 'trigger',
          },
        ],
      },
    ];
    return hull;
  };
  const controller = {
    variables: [{ name: 'InSiegeMode', defaultValue: 0 }],
    stateMachines: [
      {
        states: [
          { name: 'normal', transitions: [{ name: 'siege', condition: 'InSiegeMode!=0' }] },
          {
            name: 'siege',
            actions: [
              {
                class: 'Tr2ActionPlayCurveSet',
                curveSetName: 'ShipStandard',
                rangeName: 'SiegeLoop',
              },
            ],
            transitions: [{ name: 'normal', condition: 'InSiegeMode==0' }],
          },
        ],
      },
    ],
  };
  const event = { ...picks, event: 'siege', controllers: [controller] };

  it('fires as the trigger pulse of the range a siege state plays ends', () => {
    const [first] = eventEmitters(sieged(false), event);
    expect(first.fired).toBeGreaterThan(1.9);
    expect(first.period).toBe(ONCE);
  });

  it('repeats with a looped range', () => {
    expect(eventEmitters(sieged(true), event)[0].period).toBe(20);
  });

  it('runs no machine that does not answer the event', () => {
    expect(eventEmitters(sieged(false), { ...event, event: 'warpExit' })).toEqual([]);
  });
});

describe('eventEmitters from a curve set a state plays', () => {
  const venting = ({ looped = false, points = [[0, 0], [13, 0], [13, 1], [15, 1], [15, 0]] } = {}) => {
    const emitter = {
      class: 'Tr2GpuUniqueEmitter',
      maxLifeTime: 2,
      sizes: [1, 2, 3],
      color1: [1, 1, 1, 1],
    };
    const controller = {
      variables: [{ name: 'IsWarping', defaultValue: 0 }],
      stateMachines: [
        {
          states: [
            {
              name: 'normal',
              transitions: [{ name: 'warp', condition: 'IsWarping!=0' }],
            },
            {
              name: 'warp',
              transitions: [{ name: 'warp2normal', condition: 'IsWarping==0' }],
            },
            {
              name: 'warp2normal',
              actions: [
                {
                  class: 'Tr2ActionPlayCurveSet',
                  curveSetName: 'ShipStandard',
                  rangeName: 'Warp2Normal',
                },
              ],
            },
          ],
        },
      ],
    };
    const source = {
      class: 'Tr2CurveScalar',
      keys: points.map(([time, value]) => ({ time, value, interpolation: 0 })),
    };
    const root = {
      class: 'EveChildContainer',
      objects: [{ class: 'EveChildParticleSystem', particleEmitters: [emitter] }],
      curveSets: [
        {
          name: 'ShipStandard',
          playOnLoad: false,
          ranges: [{ name: 'Warp2Normal', startTime: 9, endTime: 18, looped }],
          bindings: [
            {
              sourceObject: source,
              sourceAttribute: 'currentValue',
              destinationObject: emitter,
              destinationAttribute: 'rate',
              scale: 10,
            },
          ],
        },
      ],
    };
    return [root, { event: 'warpExit', controllers: [controller], locatorSets: [], radius: 1 }];
  };

  it('fires a GPU emitter over the part of the range its rate is above zero', () => {
    const [burst] = firedEntry(eventEmitters(...venting()));
    expect(burst.start).toBeCloseTo(4, 1);
    expect(burst.rate).toBe(10);
    expect(burst.burst[0]).toBe(ONCE);
    expect(burst.burst[1]).toBeCloseTo(2, 1);
  });

  it('leaves a looped range and an emitter that stays on to the held looks', () => {
    expect(eventEmitters(...venting({ looped: true }))).toEqual([]);
    expect(eventEmitters(...venting({ points: [[0, 1], [18, 1]] }))).toEqual([]);
  });
});

describe('revealedEmitters', () => {
  const smoking = () => {
    const hull = ship();
    const [propagator] = hull.objects;
    Object.assign(propagator, { display: true, stopToClearDelay: 0 });
    hull.controllers = [
      {
        variables: [{ name: 'InSiegeMode', defaultValue: 0 }],
        stateMachines: [
          {
            states: [
              { name: 'normal', transitions: [{ name: 'siege', condition: 'InSiegeMode!=0' }] },
              {
                name: 'siege',
                actions: [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'show' }],
              },
            ],
          },
        ],
      },
    ];
    const wrapper = { class: 'EveChildContainer', display: false, objects: [propagator] };
    hull.objects = [wrapper];
    hull.curveSets = [
      {
        name: 'show',
        playOnLoad: false,
        curves: [],
        bindings: [
          {
            sourceObject: keys([0, 1], [1, 1]),
            sourceAttribute: 'currentValue',
            destinationObject: wrapper,
            destinationAttribute: 'display',
          },
        ],
      },
      {
        name: 'play_start',
        curves: [keys([0, 1], [0.001, 0])],
        bindings: [
          {
            sourceObject: keys([0, 1], [0.001, 0]),
            sourceAttribute: 'currentValue',
            destinationObject: propagator,
            destinationAttribute: 'trigger',
          },
        ],
      },
    ];
    return hull;
  };
  const played = [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'show' }];

  it('replays a loaded propagator that only the held state shows', () => {
    const options = { ...picks, rest: { played: [] } };
    const shown = revealedEmitters(smoking, {
      ...options,
      state: { played, held: { InSiegeMode: 1 } },
    });
    expect(shown[0].period).toBeCloseTo(5, 1);
    expect(revealedEmitters(smoking, { ...options, state: { played: [] } })).toEqual([]);
  });
});

describe('restActions held', () => {
  const play = (rangeName) => ({
    class: 'Tr2ActionPlayCurveSet',
    curveSetName: 'ShipStandard',
    rangeName,
  });
  const controller = {
    variables: [{ name: 'InSiegeMode', defaultValue: 0 }],
    stateMachines: [
      {
        states: [
          {
            name: 'normal',
            actions: [play('NormalLoop')],
            transitions: [{ name: 'siege', condition: 'InSiegeMode!=0' }],
          },
          { name: 'siege', actions: [play('SiegeLoop')] },
        ],
      },
    ],
  };
  const plays = restActions(controller, { InSiegeMode: 1 }).map(({ action }) => action);
  const rangeFor = (...names) =>
    playsFor({ name: 'ShipStandard', ranges: names.map((name) => ({ name })) }, plays)[0]
      .rangeName;

  it('plays the siege range a set has, and keeps the rest range of one without it', () => {
    expect(rangeFor('NormalLoop', 'SiegeLoop')).toBe('SiegeLoop');
    expect(rangeFor('NormalLoop')).toBe('NormalLoop');
  });
});
