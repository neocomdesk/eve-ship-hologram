import { describe, expect, it } from 'vitest';
import {
  curveValue,
  EFFECT_VERTEX_CAP,
  MORE_VERTEX_CAP,
  assertDriversRead,
  clockOf,
  effectDraws,
  write,
  uberLayer,
  effectEntries,
  effectEntry,
  effectMeshes,
  effectTextures,
  entryVertices,
  parseFactionGroups,
  pickEffects,
  playsAt,
  AT_SPEED,
  IN_WARP,
  progressOf,
  quadMesh,
  restActions,
  restEffect,
  scalarAt,
} from './hologramEffects.mjs';
import { hidden } from './hologramEffects.mjs';
import { gatherRiders, riderEntries } from './hologramRiders.mjs';

const FX = 'res:/graphics/effect/managed/space/specialfx/';
const scalar = (name, ...points) => ({
  class: 'Tr2CurveScalar',
  name,
  keys: points.map(([time, value, interpolation = 1]) => ({
    time,
    value,
    leftTangent: 0,
    rightTangent: 0,
    interpolation,
  })),
});
const bind = (sourceObject, destinationObject, destinationAttribute, rest = {}) => ({
  class: 'TriValueBinding',
  sourceObject,
  sourceAttribute: 'currentValue',
  destinationObject,
  destinationAttribute,
  ...rest,
});
const state = (name, transitions = [], actions = []) => ({
  name,
  actions,
  transitions: transitions.map(([to, condition]) => ({ name: to, condition })),
});

describe('restActions', () => {
  it('follows a controller to the state a ship at rest settles in', () => {
    const play = {
      class: 'Tr2ActionPlayCurveSet',
      curveSetName: 'ShipStandard',
    };
    const states = [
      state('start', [['branch', 'StateTime() > 0.05']]),
      state('branch', [
        ['warp', 'IsWarping!=0'],
        ['idle', 'IsWarping==0'],
      ]),
      state('idle', [
        ['normal', 'InSiegeMode==0 && InAttackingMode==0'],
        ['siege', 'InSiegeMode!=0'],
      ]),
      state('normal', [['warp', 'IsWarping!=0']], [play]),
      state('warp', [], [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'Warp' }]),
    ];
    const controller = {
      variables: [
        { name: 'IsWarping' },
        { name: 'InSiegeMode' },
        { name: 'InAttackingMode' },
        { name: 'Strength', defaultValue: 1 },
      ],
      stateMachines: [{ states, startState: states[0] }],
    };
    expect(restActions(controller)).toEqual([
      {
        action: play,
        variables: { IsWarping: 0, InSiegeMode: 0, InAttackingMode: 0, Strength: 1 },
      },
    ]);
  });

  it('stays in a state whose way out it cannot read', () => {
    const held = state('held', [['gone', 'IsAnimationPlaying("")==0']], [{ class: 'A' }]);
    const actions = restActions({
      stateMachines: [{ states: [held, state('gone')] }],
    });
    expect(actions.map(({ action }) => action.class)).toEqual(['A']);
  });
});

describe('the ship at rest', () => {
  it('is fully switched on, whatever a child file declares', () => {
    const [action] = restActions({
      variables: [{ name: 'ActivationStrength', defaultValue: 0 }],
      stateMachines: [{ states: [{ name: 'on', actions: [{ class: 'A' }] }] }],
    });
    expect(action.variables.ActivationStrength).toBe(1);
  });

  it('leaves a value the camera distance drives as the file holds it', () => {
    const area = { class: 'Tr2MeshArea' };
    restEffect({
      class: 'EveChildContainer',
      curveSets: [
        {
          bindings: [
            {
              sourceObject: { class: 'EveCameraFxAttributes' },
              sourceAttribute: 'distanceToCamera',
              destinationObject: area,
              destinationAttribute: 'display',
            },
          ],
        },
      ],
    });
    expect(area).toEqual({ class: 'Tr2MeshArea' });
  });
});

describe('scalarAt', () => {
  it('holds the ends, steps, runs straight and eases between keys', () => {
    const curve = scalar('c', [1, 2, 0], [2, 4, 1], [4, 8, 2], [6, 0]);
    expect(scalarAt(curve, 0)).toBe(2);
    expect(scalarAt(curve, 1.5)).toBe(2);
    expect(scalarAt(curve, 3)).toBe(6);
    expect(scalarAt(curve, 5)).toBe(4);
    expect(scalarAt(curve, 9)).toBe(0);
    expect(scalarAt({}, 1)).toBe(0);
  });

  it('follows the tangents of an eased key and the time scale of the curve', () => {
    const eased = scalar('c', [0, 0, 2], [2, 0]);
    eased.keys[0].rightTangent = 1;
    expect(scalarAt(eased, 1)).toBeCloseTo(0.25);
    expect(scalarAt({ ...scalar('c', [0, 0], [1, 1]), timeScale: 2, timeOffset: 0.25 }, 1)).toBe(
      0.25
    );
  });
});

describe('curveValue', () => {
  it('reads vectors and colours by channel and holds noise at its middle', () => {
    const one = scalar('x', [0, 1]);
    expect(curveValue({ class: 'Tr2CurveVector3', x: one, z: one }, 0)).toEqual([1, 0, 1]);
    expect(curveValue({ class: 'Tr2CurveColor', r: one, a: one }, 0)).toEqual([1, 0, 0, 1]);
    expect(curveValue({ class: 'TriPerlinCurve', offset: 0.25, scale: 2 }, 0)).toBe(1.25);
    expect(curveValue({ class: 'TriPerlinCurve' }, 0)).toBe(0.5);
    const half = scalar('g', [0, 0.5]);
    const [red, green, , alpha] = curveValue(
      { class: 'Tr2CurveColor', srgbOutput: true, r: one, g: half, a: half },
      0
    );
    expect([red, alpha]).toEqual([1, 0.5]);
    expect(green).toBeCloseTo(0.73, 3);
    expect(() => curveValue({ class: 'TriSineCurve' }, 0)).toThrow('TriSineCurve');
  });
});

describe('what a Triglavian core is driven by', () => {
  it('follows a condition that compares by size and waits for time', () => {
    const play = {
      class: 'Tr2ActionPlayCurveSet',
      curveSetName: 'clip',
      rangeName: 'on',
    };
    const states = [
      {
        name: 'start',
        transitions: [{ name: 'on', condition: 'Clip <=0.01 && StateTime()>0.01' }],
      },
      {
        name: 'on',
        actions: [play],
        transitions: [{ name: 'start', condition: 'Clip > 0.99' }],
      },
    ];
    const controller = {
      variables: [{ name: 'Clip' }],
      stateMachines: [{ states, startState: states[0] }],
    };
    expect(restActions(controller).map(({ action }) => action)).toEqual([play]);
  });

  it('never takes a way out that names an undeclared variable', () => {
    const play = { class: 'Tr2ActionPlayCurveSet', curveSetName: 'on' };
    const states = [
      {
        name: 'start',
        transitions: [{ name: 'on', condition: 'Missing == 0' }],
      },
      { name: 'on', actions: [play] },
    ];
    expect(restActions({ stateMachines: [{ states }] })).toEqual([]);
  });

  it('holds a fractal expression at its middle', () => {
    const expression = 'fractal(time,1,2,4)*cos(time)*.5+1';
    expect(curveValue({ class: 'Tr2CurveScalarExpression', expression }, 0)).toBe(1.25);
  });

  it('sets every axis of a size from a single number', () => {
    const node = {};
    write(node, 'scaling', 1, 3.5, [0, 0, 0, 0]);
    expect(node.scaling).toEqual([3.5, 3.5, 3.5]);
  });

  it('turns yaw into a turn about y', () => {
    const yaw = scalar('yaw', [0, Math.PI / 2]);
    const [x, y, z, w] = curveValue({ class: 'Tr2CurveEulerRotation', yaw }, 0);
    expect([x, z]).toEqual([0, 0]);
    expect([y, w].map((value) => value.toFixed(4))).toEqual(['0.7071', '0.7071']);
  });

  it('draws a black ball as solid and what is below a billboard as facing the eye', () => {
    const plain = (color) => ({
      effectFilePath: `${FX}texturecolor.fx`,
      parameters: [{ name: 'DiffuseColor', value: color }],
      resources: [{ name: 'DiffuseMap', resourcePath: 'res:/white.dds' }],
    });
    const ball = {
      class: 'EveChildMesh',
      mesh: {
        geometryResPath: 'res:/ball.gr2',
        opaqueAreas: [{ effect: plain([0, 0, 0, 1]) }],
        additiveAreas: [{ effect: plain([1, 0, 0, 1]) }],
      },
    };
    const { layers, skipped } = effectDraws({
      class: 'EveChildContainer',
      transformModifiers: [{ class: 'EveChildModifierBillboard3D' }],
      objects: [ball],
    });
    expect(skipped).toEqual([]);
    expect(layers.map(({ solid = false, facing }) => [solid, facing])).toEqual([
      [true, 2],
      [false, 2],
    ]);
  });
});

function drivenEffect() {
  const fresnel = {
    class: 'Tr2Vector4Parameter',
    name: 'FresnelFactors',
    value: [0.1, 0, 0.5, 0],
  };
  const quad = {
    class: 'EveChildQuad',
    name: 'flare',
    brightness: 0,
    translation: [1, 0, 0],
  };
  const mesh = { class: 'EveChildMesh', name: 'arc', scaling: [3, 1, 3] };
  const energy = scalar('Energy', [0, 1], [0.375, 1], [5, 0]);
  const place = {
    class: 'Tr2CurveVector3',
    name: 'Place',
    x: scalar('x', [0, -6], [0.375, -6], [5, 0]),
  };
  const lit = bind(energy, fresnel, 'value.y', { scale: 0 });
  const shone = bind(energy, quad, 'brightness', { scale: 0 });
  const strength = scalar('Control', [0, 0], [1, 1]);
  const noise = {
    class: 'TriPerlinCurve',
    name: 'noise',
    offset: 0.25,
    scale: 2,
  };
  const flicker = bind(noise, fresnel, 'value.x', {
    scale: 0.5,
    offset: [1, 0, 0, 0],
  });
  const root = {
    class: 'EveChildContainer',
    name: 'root',
    objects: [mesh, quad],
    curveSets: [
      { name: 'play_start', curves: [noise], bindings: [flicker] },
      {
        name: 'ShipStandard',
        playOnLoad: false,
        curves: [energy, place],
        ranges: [
          { name: 'NormalLoop', endTime: 0.375 },
          { name: 'Warp', startTime: 0.375, endTime: 5 },
        ],
        bindings: [
          lit,
          shone,
          bind(energy, mesh, 'scaling.y', { scale: 7 }),
          bind(place, quad, 'translation'),
          bind(null, quad, 'brightness'),
        ],
      },
      {
        name: 'Unplayed',
        playOnLoad: false,
        bindings: [bind(energy, mesh, 'scaling.x')],
      },
    ],
    controllers: [
      {
        variables: [{ name: 'Strength', defaultValue: 1 }],
        stateMachines: [
          {
            states: [
              state(
                'on',
                [],
                [
                  {
                    class: 'Tr2ActionAnimateCurveSet',
                    value: 'Strength',
                    curveSet: {
                      curves: [strength],
                      bindings: [
                        bind(strength, lit, 'scale', { scale: 3 }),
                        bind(strength, shone, 'scale', { scale: 0.15 }),
                      ],
                    },
                  },
                  { class: 'Tr2ActionPlaySound' },
                  { class: 'Tr2ActionSetExternalControllerVariable', destinationOwner: 'Owner' },
                ]
              ),
            ],
          },
        ],
      },
    ],
  };
  return { root, fresnel, quad, mesh };
}

const NORMAL = [
  {
    class: 'Tr2ActionPlayCurveSet',
    curveSetName: 'ShipStandard',
    rangeName: 'NormalLoop',
  },
];

describe('a curve past its keys', () => {
  const ramp = (over) => ({
    class: 'Tr2CurveScalar',
    keys: [
      { time: 0, value: 0, interpolation: 1 },
      { time: 2, value: 4, interpolation: 1 },
    ],
    ...over,
  });

  it('holds its end, repeats, or runs back and forth, before its keys as after them', () => {
    const at = (over, time) => curveValue(ramp(over), time);
    expect([at({}, -1), at({}, 3)]).toEqual([0, 4]);
    const cycle = { extrapolationBefore: 1, extrapolationAfter: 1 };
    expect([at(cycle, -0.5), at(cycle, 2), at(cycle, 2.5)]).toEqual([3, 4, 1]);
    const mirror = { extrapolationBefore: 2, extrapolationAfter: 2 };
    expect([at(mirror, -0.5), at(mirror, 2.5), at(mirror, 4.5)]).toEqual([1, 3, 1]);
    expect(at({ ...cycle, timeOffset: 0.5 }, 0)).toBe(3);
  });
});

describe('curveValue of an expression', () => {
  const ramp = scalar('Ramp', [0, 2]);
  const curve = (expression, over = {}) => ({
    class: 'Tr2CurveScalarExpression',
    expression,
    inputs: [ramp],
    input1: 3,
    ...over,
  });

  it('works out one made of its numbers, the time and its input curves', () => {
    expect(curveValue(curve('input1 * input2 + 1', { input2: 0.5 }), 0)).toBe(2.5);
    expect(curveValue(curve('input(0) * input1 + time'), 4)).toBe(curveValue(ramp, 4) * 3 + 4);
    expect(curveValue(curve('input4'), 0)).toBe(0);
  });

  it('holds noise at its middle, and takes an input it lacks as 0', () => {
    expect(curveValue(curve('noise(time/1)*6-1'), 0)).toBe(2);
    expect(curveValue(curve('input(3) + 1'), 0)).toBe(1);
    expect(curveValue(curve(undefined), 0)).toBe(0);
  });

  it('reads an input at a time of its own, and clamps', () => {
    expect(curveValue(curve('inputAt(0, input2)', { input2: 0.5 }), 9)).toBe(curveValue(ramp, 0.5));
    expect(curveValue(curve('clamp(input1, 0, 2)'), 0)).toBe(2);
    expect(curveValue(curve('clamp(-input1, 0, 2)'), 0)).toBe(0);
  });

  it('refuses a function it does not know', () => {
    expect(() => curveValue(curve('random(0, 1)'), 0)).toThrow('calls random');
  });

  it('turns by yaw, pitch and roll expressions, a blank one as 0', () => {
    const turn = curveValue(
      {
        class: 'Tr2CurveEulerRotationExpression',
        expressionYaw: 'input1 * pi',
        expressionPitch: 'input(0)',
        input1: 0.5,
      },
      0
    );
    [0, Math.SQRT1_2, 0, Math.SQRT1_2].forEach((part, i) => expect(turn[i]).toBeCloseTo(part));
  });
});

describe('write', () => {
  it('puts a whole vector in place of all of it, whatever part the binding names', () => {
    const light = { rotation: [0, 0, 0, 1] };
    expect(write(light, 'rotation.y', [0, 1, 0, 0], 1, [0, 0, 0, 0])).toBe(true);
    expect(light.rotation).toEqual([0, 1, 0, 0]);
    expect(write(light, 'rotation.y', 0.5, 1, [0, 0, 0, 0])).toBe(true);
    expect(light.rotation).toEqual([0, 0.5, 0, 0]);
  });
});

describe('restEffect', () => {
  it('lets a controller set the strength its looping curves are played at', () => {
    const { root, fresnel, quad, mesh } = drivenEffect();
    expect(restEffect(root, NORMAL)).toMatchObject({ lacking: [] });
    expect(fresnel.value).toEqual([1.625, 3, 0.5, 0]);
    expect(quad.brightness).toBeCloseTo(0.15);
    expect(quad.translation).toEqual([-6, 0, 0]);
    expect(mesh.scaling).toEqual([3, 7, 3]);
  });

  it('reads a strength that follows the speed as that of a ship standing still', () => {
    const { root } = drivenEffect();
    const action = root.controllers[0].stateMachines[0].states[0].actions[0];
    const steady = structuredClone(root);
    restEffect(steady, NORMAL);
    const still = structuredClone(root);
    const stillAction = still.controllers[0].stateMachines[0].states[0].actions[0];
    stillAction.value = `${action.value} + ShipSpeed()/ShipMaxSpeed()`;
    restEffect(still, NORMAL);
    stillAction.value = action.value;
    expect(still).toEqual(steady);
  });

  it('leaves alone what no controller plays', () => {
    const { root, fresnel, quad } = drivenEffect();
    restEffect(root, [
      {
        class: 'Tr2ActionPlayCurveSet',
        curveSetName: 'ShipStandard',
        rangeName: 'Absent',
      },
    ]);
    expect(fresnel.value[1]).toBe(0);
    expect(quad.brightness).toBe(0);
  });

  it('gives the time its curves are at while the ship rests', () => {
    expect(restEffect(drivenEffect().root, NORMAL).clocks.map(({ at }) => at)).toContain('t');
    const loop = clockOf({}, { from: 2, to: 6, looped: true, named: true });
    expect(loop).toEqual(['+', ['wrap', 't', 4], 2]);
    expect(clockOf({}, { from: 0, to: 4, looped: false })).toBe('t');
    expect(clockOf({ scale: 2 }, { from: 0, to: 4, looped: false })).toEqual(['*', 't', 2]);
    expect(clockOf({ scale: 2 }, { from: 1, to: 4, looped: false, named: true })).toBe(4);
  });

  it('refuses an effect driven by what the ship does', () => {
    const driven = drivenEffect().root;
    driven.controllers[0].stateMachines[0].states[0].actions[0].value = 'Damage()*2';
    expect(() => restEffect(driven, NORMAL)).toThrow('drives it by Damage()*2');
    const other = drivenEffect().root;
    other.controllers[0].stateMachines[0].states[0].actions.push({
      class: 'Tr2ActionOverlay',
    });
    expect(() => restEffect(other, NORMAL)).toThrow('Tr2ActionOverlay');
  });

  it('follows a chain of bindings however long, and refuses one that never settles', () => {
    const one = scalar('One', [0, 1]);
    const quad = { class: 'EveChildQuad', brightness: 0 };
    const links = [bind(one, quad, 'brightness', { scale: 0 })];
    for (let link = 0; link < 5; link++)
      links.push(bind(one, links.at(-1), 'scale', { scale: link === 4 ? 2 : 0 }));
    const chained = {
      class: 'EveChildContainer',
      curveSets: [{ name: 'chain', curves: [one], bindings: links }],
    };
    expect(restEffect(chained).lacking).toEqual([]);
    expect(quad.brightness).toBe(2);
    const grows = {
      class: 'Tr2CurveScalar',
      name: 'Grows',
      keys: [{ time: 0, value: 1 }],
    };
    const loop = {
      class: 'EveChildContainer',
      curveSets: [
        {
          name: 'loop',
          curves: [grows],
          bindings: [bind(grows, grows.keys[0], 'value', { scale: 2 })],
        },
      ],
    };
    expect(() => restEffect(loop)).toThrow('its bindings never settle');
  });
});

const uber = (over = {}) => ({
  effectFilePath: `${FX}ubershader.fx`,
  parameters: [{ name: 'FresnelFactors', value: [0.1, 3, 0.5, 0] }],
  constParameters: [
    { name: 'DiffuseColor', value: [0.2, 0.6, 0.7, 1] },
    { name: 'TextureScroll1', value: [0, -0.14, 0, 0] },
    { name: 'FresnelFactors', value: [9, 9, 9, 9] },
  ],
  resources: [
    { name: 'DiffuseMap1', resourcePath: 'res:/a.dds' },
    { name: 'DiffuseMap2', resourcePath: 'res:/b.dds' },
    { name: 'MaskMap', resourcePath: 'res:/m.dds' },
  ],
  ...over,
});
const meshNode = (areas, over = {}) => ({
  class: 'EveChildMesh',
  name: 'mesh',
  mesh: { geometryResPath: 'res:/geo.gr2', additiveAreas: areas },
  ...over,
});
const HALF = Math.SQRT1_2;
const QUAD = 'res:/graphics/effect/managed/space/spaceobject/v5/quad/quadv5.fx';

describe('effectDraws', () => {
  const held = (boneIndex) => ({
    class: 'EveChildContainer',
    transformModifiers: [{ class: 'EveChildModifierAttachToBone', boneIndex }],
    objects: [meshNode([{ effect: uber() }])],
  });

  it('draws what hangs on a bone at its bind pose where the file puts it', () => {
    const { layers, skipped } = effectDraws(held(1), {}, ['moving', 'still']);
    expect(layers).toHaveLength(1);
    expect(layers[0].frame.slice(12, 15)).toEqual([0, 0, 0]);
    expect(skipped).toEqual([]);
  });

  it('leaves out what hangs on a moving part, and takes a bone not written for the first', () => {
    expect(effectDraws(held(undefined), {}, ['moving', 'still'])).toMatchObject({
      layers: [],
      flares: [],
      halos: [],
      turned: [],
      distortion: [],
      traffic: [],
      opaques: [],
      lights: 0,
      skipped: ['what sits on a moving part'],
    });
  });

  it('tags what hangs on a moving part with the part it rides, when that part moves', () => {
    const flare = {
      class: 'EveChildQuad',
      translation: [1, 2, 3],
      scaling: [2, 2, 2],
      effect: { effectFilePath: `${FX}flarequad.fx` },
    };
    const { layers, flares, skipped } = effectDraws(
      { ...held(1), objects: [meshNode([{ effect: uber() }]), flare] },
      {},
      ['still', 'moving'],
      [0, 5]
    );
    expect(layers.map((layer) => layer.part)).toEqual([5]);
    expect(flares.map((drawn) => drawn.part)).toEqual([5]);
    expect(skipped).toEqual([]);
    expect(effectDraws(held(0), {}, ['still', 'moving'], [0, 5]).layers[0].part).toBeUndefined();
  });

  it('leaves in place what names a bone past the mesh list, as the engine does', () => {
    const { layers, skipped } = effectDraws(held(2), {}, ['still', 'moving'], [0, 5]);
    expect(layers).toHaveLength(1);
    expect(layers[0].part).toBeUndefined();
    expect(layers[0].spare).toBe(true);
    expect(skipped).toEqual([]);
    expect(effectDraws(held(1), {}, ['still', 'still']).layers[0].spare).toBeUndefined();
  });

  it('leaves out what hangs on a moving part that has no move, or is placed off the ship', () => {
    expect(effectDraws(held(1), {}, ['still', 'moving'], [0, 0]).skipped).toEqual([
      'what sits on a moving part',
    ]);
    expect(effectDraws(held(1), { translation: [0, 0, 4] }, ['still', 'moving'], [0, 5])).toMatchObject({
      layers: [],
      flares: [],
      halos: [],
      turned: [],
      distortion: [],
      traffic: [],
      opaques: [],
      lights: 0,
      skipped: ["what sits on a moving part, placed off the ship's frame"],
    });
  });

  it('places each layer by its parents, with the values its shader is given', () => {
    const root = {
      class: 'EveChildContainer',
      name: 'root',
      translation: [9, 9, 9],
      lights: [{}, {}],
      objects: [
        {
          class: 'EveChildContainer',
          name: 'pylon',
          translation: [10, 0, 0],
          rotation: [0, HALF, 0, HALF],
          lights: [{}],
          objects: [
            meshNode([{ name: 'arc', effect: uber() }], {
              scaling: [3, 7, 3],
              transformModifiers: [{ class: 'EveChildModifierCameraOrientedRotationConstrained' }],
            }),
          ],
        },
      ],
    };
    const { layers, lights, skipped } = effectDraws(root, {
      translation: [0, 1, 0],
    });
    expect(lights).toBe(3);
    expect(skipped).toEqual([]);
    expect(layers).toHaveLength(1);
    expect(layers[0]).toMatchObject({
      mesh: 'res:/geo.gr2',
      first: 0,
      count: 1,
      facing: 1,
      twoSided: false,
      clamp: false,
      maps: ['res:/a.dds', 'res:/b.dds', 'res:/m.dds'],
      color: [0.2, 0.6, 0.7],
      fresnel: [0.1, 3, 0.5],
      transforms: [
        [0, 0, 1, 1],
        [0, 0, 1, 1],
        [0, 0, 1, 1],
      ],
      scrolls: [
        [0, -0.14, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
    });
    const expected = [0, 0, -3, 0, 0, 7, 0, 0, 3, 0, 0, 0, 10, 1, 0, 1];
    layers[0].frame.forEach((value, i) => expect(value).toBeCloseTo(expected[i]));
  });

  it('reads the two-sided shader, one-map layers and a moved mask', () => {
    const twoSided = uber({ effectFilePath: `${FX}ubershadertwosided.fx` });
    const single = uber({
      options: [
        ['DIFFUSE_MAP_COUNT', 'ONE'],
        ['MASK_TRANSFORM', 'ON'],
        ['MASK_TEXTURE_SAMPLING', 'CLAMP'],
      ],
      constParameters: [
        { name: 'MaskTransform', value: [1, 2, 3, 4] },
        { name: 'TextureTransform2', value: [5, 5, 5, 5] },
      ],
    });
    const { layers } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([
          { effect: twoSided, index: 2, count: 3 },
          { effect: single },
          { effect: uber(), display: false },
        ]),
      ],
    });
    expect(layers.map((layer) => [layer.twoSided, layer.clamp, layer.maps.length])).toEqual([
      [true, true, 3],
      [false, true, 2],
    ]);
    expect(layers[0]).toMatchObject({ first: 2, count: 3 });
    expect(layers[1].transforms).toEqual([
      [0, 0, 1, 1],
      [0, 0, 1, 1],
      [1, 2, 3, 4],
    ]);
  });

  it('drops what is dark or flat at rest, without a word', () => {
    const dark = uber({
      parameters: [{ name: 'FresnelFactors', value: [0.1, 0, 0, 0] }],
    });
    const { layers, flares, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([{ effect: dark }]),
        meshNode([{ effect: uber() }], { scaling: [1, 1, 0] }),
        meshNode([{ effect: uber() }], { display: false }),
        {
          class: 'EveChildQuad',
          brightness: 0,
          effect: { effectFilePath: `${FX}flarequad.fx` },
        },
      ],
    });
    expect([layers, flares, skipped]).toEqual([[], [], []]);
  });

  it('sizes a flare by its own scale and the mean scale above it', () => {
    const { flares } = effectDraws({
      class: 'EveChildContainer',
      scaling: [5, 5, 5],
      objects: [
        {
          class: 'EveChildContainer',
          scaling: [2, 2, 2],
          translation: [1, 0, 0],
          objects: [
            {
              class: 'EveChildQuad',
              scaling: [3, 4, 3],
              translation: [0, 1, 0],
              color: [0.2, 0.6, 0.8, 1],
              brightness: 0.5,
              effect: { effectFilePath: `${FX}flarequad.fx` },
            },
          ],
        },
      ],
    });
    expect(flares).toEqual([{ at: [1, 2, 0], size: [6, 8], light: [0.1, 0.3, 0.4] }]);
  });

  const flareOf = (over) =>
    effectDraws({
      class: 'EveChildContainer',
      objects: [
        {
          class: 'EveChildContainer',
          scaling: [2, 2, 2],
          translation: [1, 0, 0],
          objects: [
            { class: 'EveChildQuad', effect: { effectFilePath: `${FX}flarequad.fx` }, ...over },
          ],
        },
      ],
    });

  it('draws a square quad turned in the screen, or mirrored, as an upright one', () => {
    for (const rotation of [
      [0, 0, HALF, HALF],
      [0, 0, 1, 0],
      [0, 0, Math.sin(0.3), Math.cos(0.3)],
    ]) {
      const { flares, turned, skipped } = flareOf({
        scaling: [3, 3, 3],
        rotation,
      });
      expect(skipped).toEqual([]);
      expect(turned).toEqual([]);
      expect(flares[0].size.map((side) => Math.round(side * 1e6) / 1e6)).toEqual([6, 6]);
    }
  });

  it('keeps the two sides of a quad leant out of the screen, or stretched and turned', () => {
    const leant = flareOf({ scaling: [3, 3, 3], rotation: [HALF, 0, 0, HALF] });
    expect(leant.flares).toEqual([]);
    const sides = ({ turned }) =>
      turned[0].axes.map((side) => side.map((value) => Math.round(value * 1e6) / 1e6 + 0));
    expect(sides(leant)).toEqual([
      [6, 0, 0],
      [0, 0, 6],
    ]);
    expect(leant.turned[0].at).toEqual([1, 0, 0]);
    expect(sides(flareOf({ scaling: [3, 4, 1], rotation: [0, 0, HALF, HALF] }))).toEqual([
      [0, 6, 0],
      [-8, 0, 0],
    ]);
  });

  it('writes a turned quad apart, as two sides in the eye space', () => {
    const turned = [
      {
        at: [3, 2, 1],
        axes: [
          [2, 0, 0],
          [0, 0, 4],
        ],
        light: [1, 0.5, 0],
        part: 3,
      },
    ];
    const { entry } = effectEntry(
      { layers: [], flares: [], turned },
      new Map(),
      new Map(),
      [1, 0, 1],
      2
    );
    expect(entry.flares).toEqual([]);
    expect(entry.turned).toEqual([[1, 1, 0, 0, 0, 1, 0.5, 0, 1, 0, 0, 0, 0, 0, 2, 0, 3, 0, 1]]);
  });

  it('names what it cannot draw, once each', () => {
    const quad = (effectFilePath, over = {}) => ({
      class: 'EveChildQuad',
      effect: { effectFilePath },
      ...over,
    });
    const { layers, flares, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([{ effect: uber({ effectFilePath: 'res:/other.fx' }) }]),
        meshNode([{ effect: uber({ options: [['VARIATION', 'PHONG']] }) }]),
        meshNode([{ effect: uber({ resources: [] }) }]),
        meshNode([{ effect: uber({ resources: [] }) }]),
        meshNode([], {
          transformModifiers: [{ class: 'EveChildModifierStretch' }],
        }),
        { ...meshNode([]), mesh: { opaqueAreas: [{}] } },
        quad('res:/quad.fx'),
        {
          class: 'EveChildSmartLightSet',
          objects: [meshNode([{ effect: uber() }])],
        },
        { class: 'EveChildUnknown' },
      ],
    });
    expect([layers, flares]).toEqual([[], []]);
    expect(skipped).toEqual([
      'the shader res:/other.fx',
      'the shader option VARIATION=PHONG',
      'a layer that names no texture',
      'the modifier EveChildModifierStretch',
      "a mesh's opaqueAreas",
      'the shader res:/quad.fx',
      'a EveChildUnknown',
    ]);
  });

  it('collects a solid quad-shader mesh with its own textures and where it sits', () => {
    const solid = (over = {}) => ({
      effect: {
        effectFilePath: QUAD,
        options: [['SPACE_OBJECT_TRANSPARENCY', 'SOT_OPAQUE']],
        resources: [
          { name: 'AlbedoMap', resourcePath: 'res:/a.dds' },
          { name: 'NormalMap', resourcePath: 'res:/n.dds' },
        ],
      },
      ...over,
    });
    const node = (areas, over = {}) => ({
      ...meshNode([]),
      mesh: { geometryResPath: 'res:/solid.gr2', opaqueAreas: areas },
      translation: [1, 2, 3],
      ...over,
    });
    const { opaques, layers, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        node([solid({ index: 1, count: 2 })]),
        node([
          solid({
            effect: {
              ...solid().effect,
              options: [['SPACE_OBJECT_TRANSPARENCY', 'SOT_BLEND']],
            },
          }),
        ]),
        node([solid({ reversed: true })]),
        node([{ effect: { effectFilePath: 'res:/other.fx' } }]),
        node([solid()], { display: false }),
      ],
    });
    expect(layers).toEqual([]);
    expect(opaques).toEqual([
      {
        mesh: 'res:/solid.gr2',
        first: 1,
        count: 2,
        textures: [
          { name: 'AlbedoMap', resFilePath: 'res:/a.dds' },
          { name: 'NormalMap', resFilePath: 'res:/n.dds' },
        ],
        frame: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1],
      },
    ]);
    expect(skipped).toEqual(["a mesh's opaqueAreas"]);
  });

  it('leaves out a hidden mesh, and marks an area drawn inside out', () => {
    const hidden = meshNode([{ effect: uber() }]);
    hidden.mesh.display = false;
    const { layers, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [hidden, meshNode([{ effect: uber(), reversed: true }, { effect: uber() }])],
    });
    expect(layers.map(({ inside = false }) => inside)).toEqual([true, false]);
    expect(skipped).toEqual([]);
  });

  it('draws an area turned inside out to undo a mirrored frame', () => {
    const { layers, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        {
          class: 'EveChildContainer',
          scaling: [-1, 1, 1],
          useSRT: true,
          objects: [meshNode([{ effect: uber(), reversed: true }])],
        },
      ],
    });
    expect(layers).toHaveLength(1);
    expect(layers[0].inside).toBeUndefined();
    expect(skipped).toEqual([]);
  });
  describe('motionvectorramp', () => {
    const flip = (over = {}) => ({
      effect: {
        effectFilePath: `${FX}motionvectorramp.fx`,
        parameters: [{ class: 'Tr2FloatParameter', name: 'CurrentTime', value: 0 }],
        resources: [
          { name: 'TextureMap', resourcePath: 'res:/book.dds' },
          { name: 'ColorRampMap', resourcePath: 'res:/ramp.dds' },
        ],
        options: [['INTERPOLATION', 'INTERPOLATION_DISABLED']],
        ...over,
      },
    });
    const node = (area) => ({
      class: 'EveChildMesh',
      mesh: { geometryResPath: 'res:/m.gr2', additiveAreas: [area] },
    });

    it('draws a flipbook with white in place of the maps it does not use', () => {
      const { layers, skipped } = effectDraws(node(flip()));
      expect(skipped).toEqual([]);
      expect(layers[0].maps).toEqual(Array(3).fill('res:/texture/global/white.dds#alpha'));
      expect(layers[0].motion).toMatchObject({
        maps: ['res:/book.dds#alpha', 'res:/ramp.dds#alpha', 'res:/texture/global/white.dds#alpha'],
        atlas: [6, 6, 10, 1],
        interpolate: 0,
        ramp: 1,
      });
    });

    it('refuses an option it does not draw', () => {
      const options = [['TEXTURE_TRANSFORM', 'TRANSFORM_ENABLED']];
      const { layers, skipped } = effectDraws(node(flip({ options })));
      expect(layers).toEqual([]);
      expect(skipped).toEqual(['the shader option TEXTURE_TRANSFORM=TRANSFORM_ENABLED']);
    });

    it('takes the clock from a curve that cycles', () => {
      const area = flip();
      const [clock] = area.effect.parameters;
      const curve = { ...scalar('time', [0, 0], [2, 1]), extrapolationAfter: 1 };
      const root = {
        ...node(area),
        curveSets: [{ bindings: [bind(curve, clock, 'value', { sourceAttribute: '' })] }],
      };
      restEffect(root);
      const [layer] = effectDraws(root).layers;
      expect(layer.motion.clock.length).toBe(2);
      expect(layer.motion.clock.rows.at(0)).toEqual([0, 0]);
      expect(layer.motion.clock.rows.at(-1)).toEqual([2, 1]);
    });
  });
  describe('a mesh that faces the screen', () => {
    const faced = (modifier) => ({
      ...meshNode([
        {
          effect: {
            effectFilePath: `${FX}twocolorflare.fx`,
            constParameters: [{ name: 'ColorInner', value: [1, 0.5, 0, 1] }],
          },
        },
      ]),
      transformModifiers: [{ class: modifier }],
    });

    it.each([
      ['EveChildModifierBillboard2D', 3, undefined],
      ['EveChildModifierHalo', 4, [0, 0, 1]],
    ])('turns under %s', (modifier, facing, axis) => {
      const { layers, skipped } = effectDraws(faced(modifier));
      expect(skipped).toEqual([]);
      expect(layers[0]).toMatchObject({ facing, shaded: true, twoSided: true });
      expect(layers[0].twoColor).toEqual([1, 0.5, 0, 1, 1, 1, 1, 1]);
      expect(layers[0].axis).toEqual(axis);
    });
  });
  describe('traffic', () => {
    const traffic = (sizes) => ({
      class: 'EveChildMesh',
      mesh: {
        instanceGeometryResPath: 'res:/t.gr2',
        additiveAreas: [
          {
            effect: {
              effectFilePath: `${FX.replace('specialfx/', 'spaceobject/fx/traffic/')}traffic.fx`,
              resources: [
                { name: 'PositionMap', resourcePath: 'res:/t.dds' },
                { name: 'TexMap', resourcePath: 'res:/sharp.dds' },
              ],
              constParameters: [{ name: 'SpriteSizes', value: sizes }],
            },
          },
        ],
      },
    });

    it('keeps the flight apart from the meshes', () => {
      const draws = effectDraws(traffic([1, 1, 1, 1]));
      expect(draws.layers).toEqual([]);
      expect(draws.traffic[0]).toMatchObject({
        instances: 'res:/t.gr2',
        positions: 'res:/t.dds',
        map: 'res:/sharp.dds',
      });
    });

    it('draws nothing for sprites of no size', () => {
      expect(effectDraws(traffic([0, 0, 0, 0])).traffic).toEqual([]);
    });
  });
  describe('childhazespherical', () => {
    const haze = (data) =>
      meshNode([
        {
          effect: {
            effectFilePath: `${FX}environment/childhazespherical.fx`,
            options: [['COLOR_COUNT', 'ONE']],
            constParameters: [
              { name: 'HazeColor', value: [1, 0.5, 0, 1] },
              { name: 'HazeData', value: data },
            ],
          },
        },
      ]);

    it('takes its one colour for both', () => {
      const [layer] = effectDraws(haze([3, 0.5, 0, 2])).layers;
      expect(layer.haze).toEqual([1, 0.5, 0, 1, 1, 0.5, 0, 1, 3, 0.5, 2]);
    });

    it('draws nothing at no strength', () => {
      expect(effectDraws(haze([3, 0, 0, 2])).layers).toEqual([]);
    });
  });
  describe('transparent areas', () => {
    const shaded = (path, parameters, over = {}) => ({
      effect: {
        effectFilePath: `${FX}${path}`,
        parameters,
        resources: [{ name: 'DiffuseMap', resourcePath: 'res:/d.dds' }],
        ...over,
      },
    });
    const node = (...areas) => ({
      class: 'EveChildMesh',
      mesh: { geometryResPath: 'res:/geo.gr2', transparentAreas: areas },
    });
    const smoke = (alpha) => {
      const area = { effect: uber() };
      area.effect.constParameters = [{ name: 'DiffuseColor', value: [0, 0, 0, alpha] }];
      area.effect.parameters = [{ name: 'FresnelFactors', value: [1, 0, 0, 0] }];
      return area;
    };

    it('keeps the alpha, even of a layer that gives no light, and asks for maps with theirs', () => {
      const { layers, skipped } = effectDraws(node(smoke(0.5)));
      expect(skipped).toEqual([]);
      expect(layers.map(({ alpha, color }) => [alpha, color])).toEqual([[0.5, [0, 0, 0]]]);
      expect(layers[0].maps.every((map) => map.endsWith('#alpha'))).toBe(true);
    });

    it('drops a layer whose alpha hides it', () => {
      expect(effectDraws(node(smoke(0), smoke(-0.1))).layers).toEqual([]);
    });

    it('takes texturecolor’s alpha times its brightness, and draws both faces', () => {
      const { layers } = effectDraws(
        node(
          shaded('texturecolor.fx', [
            { name: 'DiffuseColor', value: [1, 1, 1, 0.5] },
            { class: 'Tr2FloatParameter', name: 'Brightness', value: 0.5 },
          ])
        )
      );
      expect(layers[0]).toMatchObject({ alpha: 0.25, twoSided: true });
    });

    it('names a shader it does not draw', () => {
      expect(effectDraws(node(shaded('unknown.fx', []))).skipped).toEqual([
        `the shader ${FX}unknown.fx`,
      ]);
    });
  });
});

const layer = (over = {}) => ({
  mesh: 'res:/geo.gr2',
  first: 1,
  count: 2,
  facing: 1,
  twoSided: false,
  clamp: true,
  maps: ['res:/a.dds', 'res:/m.dds'],
  color: [0.2, 0.6, 0.7],
  fresnel: [0.1, 3, 0.5],
  transforms: [
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
  ],
  scrolls: [
    [0, -0.14, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  frame: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 12, 4, 6, 1],
  ...over,
});
const GEOMETRY = new Map([
  [
    'res:/geo.gr2',
    {
      vertices: [{ position: [2, 4, 6], normal: [0, 1, 0], uv: [0.25, 0.75] }],
      indices: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      groups: [
        [0, 1],
        [1, 2],
        [3, 1],
      ],
    },
  ],
]);
const FILES = new Map([
  ['res:/a.dds', 'a.11'],
  ['res:/m.dds', 'm.22'],
]);

describe('effectEntry', () => {
  it('writes meshes, layers and flares in the hull space the client draws in', () => {
    const draws = {
      layers: [
        layer(),
        layer({ maps: ['res:/gone.dds', 'res:/m.dds'] }),
        layer({ mesh: 'res:/gone.gr2' }),
      ],
      flares: [{ at: [4, 4, 6], size: [1, 3], light: [0.1, 0.2, 0.3] }],
    };
    expect(effectTextures([draws])).toEqual(['res:/a.dds', 'res:/m.dds', 'res:/gone.dds']);
    expect(effectMeshes([draws])).toEqual(['res:/geo.gr2', 'res:/gone.gr2']);
    const { entry, lost } = effectEntry(draws, GEOMETRY, FILES, [2, 4, 6], 2);
    expect(lost).toBe(2);
    expect(entry).toEqual({
      meshes: [
        {
          vertices: [1, 2, 3, 0, 1, 0, 0.25, 0.75],
          indices: GEOMETRY.get('res:/geo.gr2').indices,
        },
      ],
      layers: [
        {
          mesh: 0,
          first: 3,
          count: 9,
          facing: 1,
          twoSided: 0,
          clamp: 1,
          maps: ['a.11', 'm.22'],
          frame: [1, 0, 0, 0, 2, 0, 0, 0, 1, 5, 0, 0],
          color: [0.2, 0.6, 0.7],
          fresnel: [0.1, 3, 0.5],
          transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
          scrolls: [0, -0.14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        },
      ],
      flares: [[1, 0, 0, 0.5, 1.5, 0.1, 0.2, 0.3]],
    });
  });
});

describe('effectEntry with transparent layers', () => {
  it('does not count their own meshes against the cap, so nothing added is displaced', () => {
    const meshes = [{ vertices: Array(8).fill(0) }, { vertices: Array(16).fill(0) }];
    expect(entryVertices({ meshes, layers: [{ mesh: 0 }], alphaLayers: [{ mesh: 1 }] })).toBe(1);
    expect(entryVertices({ meshes, layers: [{ mesh: 1 }], alphaLayers: [{ mesh: 1 }] })).toBe(3);
  });

  it('writes them under their own key, which a released viewer does not read', () => {
    const draws = {
      layers: [layer(), layer({ alpha: 0.5, maps: ['res:/a.dds#alpha', 'res:/m.dds#alpha'] })],
      flares: [],
    };
    const files = new Map([...FILES, ['res:/a.dds#alpha', 'a.33'], ['res:/m.dds#alpha', 'm.44']]);
    const { entry } = effectEntry(draws, GEOMETRY, files, [0, 0, 0], 1);
    expect(entry.layers.map((drawn) => [drawn.maps, drawn.alpha])).toEqual([
      [['a.11', 'm.22'], undefined],
    ]);
    expect(entry.alphaLayers.map((drawn) => [drawn.maps, drawn.alpha])).toEqual([
      [['a.33', 'm.44'], 0.5],
    ]);
  });
});

describe('effectEntries', () => {
  it('keys the sets by hull and faction, and names a hull once per problem', () => {
    const draws = { layers: [layer()], flares: [] };
    const lacking = {
      layers: [layer({ maps: ['res:/gone.dds'] })],
      flares: [],
    };
    const entry = (group, of) => ({
      centre: [0, 0, 0],
      size: 1,
      sets: [{ group, draws: of }],
    });
    const { effects, problems } = effectEntries(
      {
        frigate__base: entry('fx', draws),
        cruiser__base: entry('primary', lacking),
        cruiser__navy: entry('primary', lacking),
      },
      GEOMETRY,
      FILES
    );
    expect(Object.keys(effects)).toEqual(['frigate__base']);
    expect(effects.frigate__base[0]).toMatchObject({ group: 'fx', flares: [] });
    expect(problems).toEqual([
      'cruiser: 1 effect layers lack a mesh or a texture, so are not drawn',
    ]);
  });

  it('leaves out the set that takes a hull past the vertices it may carry', () => {
    const big = (path, count) => [
      path,
      {
        vertices: Array.from({ length: count }, () => GEOMETRY.get('res:/geo.gr2').vertices[0]),
        indices: [0, 0, 0],
        groups: [[0, 1]],
      },
    ];
    const meshes = new Map([
      big('res:/a.gr2', 3000),
      big('res:/b.gr2', 1097),
      big('res:/c.gr2', 96),
    ]);
    const set = (mesh) => ({
      group: 'fx',
      draws: { layers: [layer({ mesh, first: 0, count: 1 })], flares: [] },
    });
    const { effects, carried, problems } = effectEntries(
      {
        frigate__base: {
          centre: [0, 0, 0],
          size: 1,
          sets: [set('res:/a.gr2'), set('res:/b.gr2'), set('res:/c.gr2')],
        },
      },
      meshes,
      FILES
    );
    expect(EFFECT_VERTEX_CAP).toBe(4096);
    expect(carried).toEqual({ frigate__base: 3096 });
    expect(effects.frigate__base.map((entry) => entry.meshes[0].vertices.length / 8)).toEqual([
      3000, 96,
    ]);
    expect(problems).toEqual([]);
  });

  it('counts no vertices for what a bone past the mesh list newly draws, so nothing is moved out', () => {
    const vertex = GEOMETRY.get('res:/geo.gr2').vertices[0];
    const sized = (path, count) => [
      path,
      {
        vertices: Array.from({ length: count }, () => vertex),
        indices: [0, 0, 0],
        groups: [[0, 1]],
      },
    ];
    const meshes = new Map([sized('res:/a.gr2', 4000), sized('res:/b.gr2', 200)]);
    const set = (mesh, over) => ({
      group: 'fx',
      draws: { layers: [layer({ mesh, first: 0, count: 1, ...over })], flares: [] },
    });
    const { effects, more, carried } = effectEntries(
      {
        frigate__base: {
          centre: [0, 0, 0],
          size: 1,
          sets: [set('res:/b.gr2', { spare: true }), set('res:/a.gr2')],
        },
      },
      meshes,
      FILES
    );
    expect(effects.frigate__base).toHaveLength(2);
    expect(more).toEqual({});
    expect(carried).toEqual({ frigate__base: 4000 });
  });

  it('puts a set past the cap in the more sets, up to the vertices they may carry', () => {
    const big = (path, count) => [
      path,
      {
        vertices: Array.from({ length: count }, () => GEOMETRY.get('res:/geo.gr2').vertices[0]),
        indices: [0, 0, 0],
        groups: [[0, 1]],
      },
    ];
    const meshes = new Map([
      big('res:/a.gr2', 4000),
      big('res:/b.gr2', MORE_VERTEX_CAP - 10),
      big('res:/c.gr2', 200),
      big('res:/d.gr2', 10),
    ]);
    const set = (mesh) => ({
      group: 'fx',
      draws: { layers: [layer({ mesh, first: 0, count: 1 })], flares: [] },
    });
    const { effects, more, carriedMore, problems } = effectEntries(
      {
        frigate__base: {
          centre: [0, 0, 0],
          size: 1,
          sets: ['a', 'b', 'c', 'd'].map((name) => set(`res:/${name}.gr2`)),
        },
      },
      meshes,
      FILES
    );
    const counts = (entries) => entries.map((entry) => entry.meshes[0].vertices.length / 8);
    expect(counts(effects.frigate__base)).toEqual([4000, 10]);
    expect(counts(more.frigate__base)).toEqual([MORE_VERTEX_CAP - 10]);
    expect(more.frigate__base[0]).toMatchObject({ group: 'fx' });
    expect(carriedMore).toEqual({ frigate__base: MORE_VERTEX_CAP - 10 });
    expect(problems).toEqual([
      `frigate: an effect set of 200 vertices is left out, past the ${EFFECT_VERTEX_CAP + MORE_VERTEX_CAP} a hull may carry`,
    ]);
  });
});

describe('pickEffects', () => {
  const drawn = (over = {}) => ({
    layers: [layer()],
    flares: [],
    skipped: [],
    lights: 0,
    flickers: 0,
    ...over,
  });
  const pick = (...sets) => ({
    sets,
    controllers: ['res:/c.red'],
    centre: [0, 0, 0],
    size: 1,
  });
  const items = (visibilityGroup, ...paths) => ({
    visibilityGroup,
    items: paths.map((redFilePath) => ({ redFilePath })),
  });

  it('draws a hull once for each faction, in that faction’s colours', async () => {
    const reader = {
      async draws(controllers, item, colors) {
        return drawn({ tint: colors.Primary });
      },
    };
    const { picked } = await pickEffects({
      reader,
      picks: { frigate: pick(items('fx', 'lit.red')) },
      types: [
        ['frigate', 'base'],
        ['frigate', 'navy'],
        ['frigate', 'base'],
      ],
      factionGroups: { base: ['fx'], navy: ['fx'] },
      factionColors: { base: { Primary: 1 }, navy: { Primary: 2 } },
    });
    expect(Object.keys(picked)).toEqual(['frigate__base', 'frigate__navy']);
    expect(picked.frigate__navy.sets[0].draws.tint).toBe(2);
  });

  it('leaves a transparent layer on a moving part out of the riders, which are only added', async () => {
    const reader = {
      async draws() {
        return drawn({ layers: [layer({ part: 3 }), layer({ part: 3, alpha: 1 })] });
      },
    };
    const { picked, riders } = await pickEffects({
      reader,
      picks: { frigate: pick(items('fx', 'lit.red')) },
      types: [['frigate', 'base']],
      factionGroups: { base: ['fx'] },
    });
    expect(picked.frigate__base.sets[0].draws.layers.map((kept) => kept.alpha)).toEqual([1]);
    expect(riders.frigate__base.layers.map((ridden) => ridden.alpha)).toEqual([undefined]);
  });

  it('keeps the solid meshes a faction shows, with their group, in their own list', async () => {
    const solid = {
      mesh: 'res:/solid.gr2',
      first: 0,
      count: 1,
      textures: [],
      frame: [],
    };
    const reader = {
      async draws() {
        return drawn({ layers: [], opaques: [solid] });
      },
    };
    const { picked, opaques, problems } = await pickEffects({
      reader,
      picks: { frigate: pick(items('fx', 'a.red'), items('hidden', 'b.red')) },
      types: [['frigate', 'base']],
      factionGroups: { base: ['fx'] },
    });
    expect(picked).toEqual({});
    expect(opaques).toEqual({ frigate__base: [{ ...solid, group: 'fx' }] });
    expect(problems).toEqual([]);
  });

  it('picks what a faction shows, and says what was left out of what it draws', async () => {
    const asked = [];
    const reader = {
      async draws(controllers, item) {
        asked.push([controllers, item.redFilePath]);
        if (item.redFilePath === 'bad.red') throw new Error('the class Odd is not read');
        if (item.redFilePath === 'dark.red') return drawn({ layers: [], skipped: ['a Spark'] });
        return drawn({
          lights: 2,
          flickers: 1,
          skipped: ['a Spark', 'a turned flare'],
        });
      },
    };
    const { picked, problems } = await pickEffects({
      reader,
      picks: {
        frigate: pick(items('fx', 'lit.red', 'bad.red'), items('hidden', 'unseen.red')),
        cruiser: pick(items('primary', 'lit.red')),
        barge: pick(items('primary', 'bad.red', 'dark.red')),
        hauler: pick(items('primary', 'bad.red'), {
          ...items('primary'),
          unreadable: true,
        }),
        shuttle: pick(items('fx', 'lit.red')),
      },
      types: [
        ['frigate', 'base'],
        ['cruiser', 'base'],
        ['barge', 'base'],
        ['hauler', 'base'],
        ['shuttle', 'bare'],
      ],
      factionGroups: { base: ['primary', 'fx'], bare: ['primary'] },
      pointLit: ['cruiser'],
    });
    expect(asked.map(([, path]) => path)).toEqual([
      'lit.red',
      'bad.red',
      'lit.red',
      'bad.red',
      'dark.red',
      'bad.red',
    ]);
    expect(asked[0][0]).toEqual(['res:/c.red']);
    expect(Object.keys(picked)).toEqual(['frigate__base', 'cruiser__base']);
    expect(picked.frigate__base.sets).toHaveLength(1);
    expect(picked.frigate__base.sets[0].group).toBe('fx');
    expect(problems).toEqual([
      'effects drawn without a Spark on 2 hulls (frigate, cruiser)',
      'effects drawn without a turned flare on 2 hulls (frigate, cruiser)',
      'effects drawn without the light they cast on the hull on 1 hulls (frigate)',
      'effects drawn without their flicker, held still on 2 hulls (frigate, cruiser)',
      'effects drawn in part on 1 hulls (frigate): the class Odd is not read',
      'effects not drawn on 1 hulls (barge): a Spark',
      'effects not drawn on 2 hulls (barge, hauler): the class Odd is not read',
      'effects not drawn on 1 hulls (hauler): a child set could not be read',
    ]);
  });
});

describe('parseFactionGroups', () => {
  const u16 = (value) => {
    const out = Buffer.alloc(2);
    out.writeUInt16LE(value);
    return out;
  };
  const u32 = (value) => {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(value);
    return out;
  };
  const table = (strings, encoding) => {
    const body = Buffer.from(strings.join('\0') + '\0', encoding);
    return Buffer.concat([u32(2 + body.length), u16(strings.length), body]);
  };
  const strings = [
    '',
    'EveSOFDataFactionVisibilityGroupSet',
    'visibilityGroups',
    'EveSOFDataGenericString',
    'str',
    'primary',
    'soctbase_fx',
  ];
  const group = (id, name) => Buffer.concat([u32(id), u32(6), u16(3), u16(4), u16(name)]);
  const file = (...body) =>
    Buffer.concat([
      u32(0xb1acf11e),
      u32(1),
      table(strings, 'latin1'),
      table([''], 'utf16le'),
      ...body,
    ]);

  it("reads the groups a faction shows, from the middle of the faction's file", () => {
    const groups = Buffer.concat([u16(1), u16(2), u32(2), group(8, 5), group(9, 6)]);
    const bytes = file(u32(77), u32(5), u32(7), u32(groups.length), groups, u32(0));
    expect(parseFactionGroups(bytes)).toEqual(['primary', 'soctbase_fx']);
    expect(parseFactionGroups(file(u32(0)))).toEqual([]);
  });
});

describe('effects the Perseverance hangar and vents use', () => {
  const sized = (class_, areas, over = {}) =>
    meshNode(areas, {
      class: class_,
      scaling: [30, 20, 20],
      translation: [1, 2, 3],
      ...over,
    });
  const only = (node) => effectDraws({ class: 'EveChildContainer', objects: [node] });
  const textured = (path, parameters, resources) => ({
    index: 0,
    effect: { effectFilePath: `${FX}${path}`, parameters, resources },
  });

  it('draws a layer of three maps with two of them, at the level the third leaves', () => {
    const three = uber({ options: [['DIFFUSE_MAP_COUNT', 'THREE']] });
    const layer = uberLayer({ index: 0 }, three);
    expect(layer.maps).toEqual(uberLayer({ index: 0 }, uber()).maps);
    expect(layer.color).toEqual([0.1, 0.3, 0.35]);
  });

  it('fades a depth layer over half its own length, a beam over its depth along the view', () => {
    const on = { options: [['UBER_DEPTH', 'UBER_DEPTH_ON']] };
    const depth = { ...on, parameters: [{ name: 'Depth', value: [25, 0, 0, 0] }] };
    expect(uberLayer({ index: 0 }, uber()).soft).toBeUndefined();
    expect(uberLayer({ index: 0 }, uber(on)).soft).toEqual([10, 0, 0, 0.5]);
    expect(uberLayer({ index: 0 }, uber(depth)).soft).toEqual([25, 0, 0, 0.5]);
    const beam = uber({ ...on, effectFilePath: `${FX}ubershaderinstanced.fx` });
    expect(uberLayer({ index: 0 }, beam).soft).toEqual([0, 1, 1, 0]);
  });

  it('writes the depth fade in hull sizes', () => {
    const effect = uber({ options: [['UBER_DEPTH', 'UBER_DEPTH_ON']] });
    const draws = only(meshNode([{ effect }]));
    const geometry = new Map([['res:/geo.gr2', { vertices: [], indices: [], groups: [[0, 1]] }]]);
    const files = new Map(
      ['res:/a.dds', 'res:/b.dds', 'res:/m.dds'].map((map) => [map, map])
    );
    const { entry } = effectEntry(draws, geometry, files, [0, 0, 0], 4000);
    expect(entry.layers[0].soft).toEqual([0.0025, 0, 0, 0.000125]);
  });

  it('draws a plain textured mesh as one even layer against a white mask', () => {
    const area = textured(
      'texturecolor.fx',
      [
        { name: 'DiffuseColor', value: [0.2, 0.4, 0.6, 1] },
        { name: 'Brightness', value: [2, 0, 0, 0] },
        { name: 'TextureScaling', value: [3, 4, 1, 1] },
        { name: 'TextureTranslation', value: [5, 6, 0, 0] },
      ],
      [{ name: 'DiffuseMap', resourcePath: 'res:/radial.dds' }]
    );
    const { layers, skipped } = only(meshNode([area]));
    expect(skipped).toEqual([]);
    expect(layers[0].maps).toEqual(['res:/radial.dds', 'res:/texture/global/white.dds']);
    expect(layers[0].color).toEqual([0.4, 0.8, 1.2]);
    expect(layers[0].fresnel).toEqual([0, 1, 0]);
    expect(layers[0].transforms[0]).toEqual([5, 6, 3, 4]);
  });

  it('takes a plain layer’s brightness from a lone number', () => {
    const area = textured(
      'texturecolor.fx',
      [
        { name: 'DiffuseColor', value: [0.2, 0.4, 0.6, 1] },
        { class: 'Tr2FloatParameter', name: 'Brightness', value: 0.5 },
      ],
      [{ name: 'DiffuseMap', resourcePath: 'res:/radial.dds' }]
    );
    expect(only(meshNode([area])).layers[0].color).toEqual([0.1, 0.2, 0.3]);
  });

  it('skips a layer with a setting it could not read', () => {
    const area = textured(
      'texturecolor.fx',
      [{ class: 'Tr2FloatParameter', unread: true }],
      [{ name: 'DiffuseMap', resourcePath: 'res:/radial.dds' }]
    );
    const { layers, skipped } = only(meshNode([area]));
    expect(layers).toEqual([]);
    expect(skipped).toEqual(['a shader setting it could not read']);
  });

  it('draws a glow card that turns to the eye as a flare', () => {
    const area = textured(
      'lensflares/flare.fx',
      [
        { name: 'DiffuseColor', value: [0.2, 0.4, 0.6, 1] },
        { name: 'Brightness', value: [0.5, 0, 0, 0] },
      ],
      []
    );
    const card = sized('EveChildMesh', [area], {
      transformModifiers: [{ class: 'EveChildModifierBillboard2D' }],
    });
    const { flares, layers, skipped } = only(card);
    expect(skipped).toEqual([]);
    expect(layers).toEqual([]);
    expect(flares).toEqual([{ at: [1, 2, 3], size: [30, 20], light: [0.1, 0.2, 0.3], soft: true }]);
    const { entry } = effectEntry(only(card), new Map(), new Map(), [0, 0, 0], 10);
    expect(entry.flares[0].slice(3, 5)).toEqual([-3, 2]);
  });

  it.each([
    ['curve set', { curveSets: [{ unread: true }] }],
    ['binding', { curveSets: [{ bindings: [{ unread: true }] }] }],
    ['curve', { curveSets: [{ bindings: [{ sourceObject: { unread: true } }] }] }],
    ['controller', { controllers: [{ unread: true }] }],
  ])('refuses an effect with a %s it could not read', (_, driven) => {
    const root = { class: 'EveChildContainer', ...driven };
    expect(() => assertDriversRead(root)).toThrow('could not read');
  });
});

describe('write', () => {
  it('leaves a number a vector is bound to, as the engine does', () => {
    const held = { input1: 0.5 };
    expect(write(held, 'input1', [1, 2, 3], 1, [0, 0, 0, 0])).toBe(false);
    expect(held.input1).toBe(0.5);
    const unset = { class: 'Tr2CurveScalarExpression' };
    expect(write(unset, 'input2', [1, 2, 3, 4], 1, [0, 0, 0, 0])).toBe(false);
    expect(unset.input2).toBeUndefined();
  });
});

describe('what drives an effect', () => {
  const bound = (source, sourceAttribute, target, attribute) => ({
    class: 'EveChildContainer',
    curveSets: [
      { playOnLoad: true, bindings: [bind(source, target, attribute, { sourceAttribute })] },
    ],
  });

  it('reads a vector of expressions, and one part of it', () => {
    const curve = {
      class: 'Tr2CurveVector3Expression',
      expressionX: 'input1',
      expressionY: 'input1*2',
      input1: 3,
    };
    expect(curveValue(curve, 0)).toEqual([3, 6, 0]);
    const target = { class: 'Tr2CurveScalar' };
    restEffect(bound(curve, 'currentValue.y', target, 'timeOffset'));
    expect(target.timeOffset).toBe(6);
  });

  it('takes a curve random number as the middle of its range', () => {
    const curve = (expression) => ({ class: 'Tr2CurveScalarExpression', expression });
    expect(curveValue(curve('randconst(0, 12)'), 0)).toBe(6);
    expect(curveValue(curve('randomConstant(2, 4) + randhash(0, 2, time)'), 0)).toBe(4);
  });

  it('gives a switched-on ship full strength, no kills and no firing turrets', () => {
    const fx = { class: 'EveSpaceObjectFxAttributes' };
    const target = {};
    restEffect(bound(fx, 'activationStrength', target, 'input2'));
    restEffect(bound(fx, 'killCount', target, 'input3'));
    expect(target).toEqual({ input2: 1, input3: 0 });
    expect(() => restEffect(bound(fx, 'ship', target, 'input1'))).toThrow("the ship's ship");
  });

  it('reads a controller variable another binding wrote', () => {
    const fx = { class: 'EveSpaceObjectFxAttributes' };
    const variable = { class: 'Tr2ControllerFloatVariable', name: 'kills', defaultValue: 4 };
    const target = {};
    const bindings = [
      bind(fx, variable, 'value', { sourceAttribute: 'killCount' }),
      bind(variable, target, 'input1', { sourceAttribute: 'value', offset: [1, 0, 0, 0] }),
    ];
    restEffect({ class: 'EveChildContainer', curveSets: [{ playOnLoad: true, bindings }] });
    expect(variable.value).toBe(0);
    expect(target.input1).toBe(1);
  });

  it('lets the last of two bindings on one value win, as the engine does each frame', () => {
    const target = {};
    const bindings = [
      bind(scalar('a', [0, 1]), target, 'brightness'),
      bind(scalar('b', [0, 2]), target, 'brightness'),
    ];
    restEffect({ class: 'EveChildContainer', curveSets: [{ playOnLoad: true, bindings }] });
    expect(target.brightness).toBe(2);
  });

  it('is read past a sound curve', () => {
    const curveSets = [{ curves: [{ class: 'AudEventCurve', unread: true }] }];
    expect(() => assertDriversRead({ class: 'EveChildContainer', curveSets })).not.toThrow();
  });
});

describe('playsAt', () => {
  const play = { class: 'Tr2ActionPlayCurveSet', curveSetName: 'a' };
  const controller = (...actions) => ({
    stateMachines: [{ states: [state('start', [], actions)] }],
  });

  it('finds the curve sets played at rest beside actions it does not read', () => {
    expect(playsAt(controller({ class: 'Tr2ActionAnimateValue', unread: true }, play))).toEqual([
      play,
    ]);
  });

  it('refuses a controller whose states or plays could not be read', () => {
    expect(() => playsAt({ stateMachines: [{ states: [{ unread: true }] }] })).toThrow(
      'could not be read'
    );
    expect(() => playsAt(controller({ ...play, unread: true }))).toThrow('could not be read');
  });
});

describe('black areas and billboards', () => {
  const plain = (over = {}) => ({
    effect: {
      effectFilePath: 'res:/graphics/effect/managed/space/specialfx/texturecolor.fx',
      parameters: [{ name: 'DiffuseColor', value: [0, 0, 0, 1] }],
      resources: [{ name: 'DiffuseMap', resourcePath: 'res:/white.dds' }],
      ...over,
    },
  });
  const glow = plain({ parameters: [{ name: 'DiffuseColor', value: [1, 0, 0, 1] }] });
  const ball = (opaque, over = {}) => ({
    class: 'EveChildMesh',
    mesh: { geometryResPath: 'res:/ball.gr2', opaqueAreas: [opaque], additiveAreas: [glow] },
    ...over,
  });

  it.each([
    ['setting', plain({ parameters: [{ unread: true }] }), 'a shader setting it could not read'],
    ['missing texture', plain({ resources: [] }), 'a layer that names no texture'],
  ])('skips only the black area with a bad %s', (_, area, why) => {
    const { layers, skipped } = effectDraws(ball(area));
    expect(layers.map(({ solid = false }) => solid)).toEqual([false]);
    expect(skipped).toEqual([why]);
  });

  it('keeps a driven lone number a number', () => {
    const lone = { class: 'Tr2FloatParameter', name: 'Brightness' };
    write(lone, 'value', 0.5, 1, [0, 0, 0, 0]);
    expect(lone.value).toBe(0.5);
  });

  it('gives a part below a billboard its own turn, and the billboard only its size', () => {
    const quarter = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    const { layers, skipped } = effectDraws({
      class: 'EveChildContainer',
      rotation: quarter,
      objects: [
        {
          class: 'EveChildContainer',
          scaling: [2, 2, 2],
          rotation: quarter,
          transformModifiers: [{ class: 'EveChildModifierBillboard3D' }],
          objects: [ball(plain(), { scaling: [3, 3, 3], rotation: quarter })],
        },
      ],
    });
    expect(skipped).toEqual([]);
    const [{ frame }] = layers;
    expect(frame.slice(0, 11).map((value) => Math.round(value) + 0)).toEqual([
      0, 6, 0, 0, -6, 0, 0, 0, 0, 0, 6,
    ]);
  });
});

describe('what a lenient read may not guess', () => {
  it.each([
    ['expression input', { curveSets: [{ curves: [{ inputs: [{ unread: true }] }] }] }],
    [
      'channel',
      {
        curveSets: [{ bindings: [{ sourceObject: { x: { unread: true } } }] }],
      },
    ],
    ['state', { controllers: [{ stateMachines: [{ states: [{ unread: true }] }] }] }],
  ])('refuses a file with an unread %s', (_, driven) => {
    expect(() => assertDriversRead({ class: 'EveChildContainer', ...driven })).toThrow(
      'could not read'
    );
  });

  it('reads past a binding that writes into a part that is not drawn', () => {
    const bindings = [{ sourceObject: {}, destinationObject: { unread: true } }];
    expect(() =>
      assertDriversRead({
        class: 'EveChildContainer',
        curveSets: [{ bindings }],
      })
    ).not.toThrow();
  });

  it('names a faction colour the faction lacks', () => {
    const root = {
      class: 'EveChildContainer',
      curveSets: [
        {
          playOnLoad: true,
          bindings: [
            {
              sourceObject: { class: 'EveChildInheritProperties' },
              sourceAttribute: 'Primary',
              destinationObject: {},
              destinationAttribute: 'color',
            },
          ],
        },
      ],
    };
    expect(restEffect(root, [], {}).lacking).toEqual(['Primary']);
  });
});

describe('a controller’s actions', () => {
  const played = (action) => ({
    class: 'EveChildContainer',
    controllers: [{ stateMachines: [{ states: [state('start', [], [action])] }] }],
  });

  it('are refused at rest when not read, and ignored in the check of what drives the file', () => {
    const root = played({ class: 'Tr2ActionPlayCurveSet', unread: true });
    expect(() => assertDriversRead(root)).not.toThrow();
    expect(() => restEffect(root)).toThrow('is not read');
  });
});

describe('hidden', () => {
  it('is a part switched off in its file or settled to nothing at rest', () => {
    for (const display of [false, 0, -1, Number.NaN]) expect(hidden({ display })).toBe(true);
    for (const display of [true, 1, 0.5, undefined]) expect(hidden({ display })).toBe(false);
  });
});

describe('the halo modifier', () => {
  const quad = (over = {}) => ({
    class: 'EveChildQuad',
    color: [0.2, 0.4, 0.6, 1],
    brightness: 0.5,
    effect: { effectFilePath: `${FX}flarequad.fx` },
    ...over,
  });
  const halo = (objects, over = {}) => ({
    class: 'EveChildContainer',
    transformModifiers: [{ class: 'EveChildModifierHalo' }],
    objects,
    ...over,
  });

  it('names a leant quad under it, which it cannot draw', () => {
    const { halos, turned, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [halo([quad({ rotation: [HALF, 0, 0, HALF] })])],
    });
    expect([halos, turned]).toEqual([[], []]);
    expect(skipped).toEqual(['a turned flare']);
  });

  it('takes the size from the whole frame and fades round its third axis', () => {
    const { flares, halos, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        halo([quad({ scaling: [3, 4, 1], translation: [0, 0, 1] })], {
          scaling: [2, 2, 5],
          translation: [1, 2, 3],
        }),
      ],
    });
    expect(skipped).toEqual([]);
    expect(flares).toEqual([]);
    expect(halos).toEqual([
      {
        at: [1, 2, 3],
        offset: [0, 0, 5],
        axis: [0, 0, 1],
        size: [9, 12],
        light: [0.1, 0.2, 0.3],
      },
    ]);
  });

  it('keeps the halo through a container inside it', () => {
    const { halos } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        halo([{ class: 'EveChildContainer', translation: [1, 0, 0], objects: [quad()] }], {
          scaling: [2, 2, 2],
        }),
      ],
    });
    expect(halos).toEqual([expect.objectContaining({ at: [0, 0, 0], offset: [2, 0, 0] })]);
  });

  it('draws a lens flare card under it as a soft glow', () => {
    const { halos, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        {
          class: 'EveChildMesh',
          transformModifiers: [{ class: 'EveChildModifierHalo' }],
          scaling: [6, 8, 2],
          mesh: {
            additiveAreas: [{ effect: { effectFilePath: `${FX}lensflares/flare.fx` } }],
          },
        },
      ],
    });
    expect(skipped).toEqual([]);
    expect(halos).toEqual([
      expect.objectContaining({ size: [6, 8], soft: true, offset: [0, 0, 0] }),
    ]);
  });

  it('names a mesh it cannot draw inside one', () => {
    const { skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [halo([{ class: 'EveChildMesh', mesh: {} }])],
    });
    expect(skipped).toEqual(['a mesh under the modifier EveChildModifierHalo']);
  });

  it('writes its flares apart from the ones every viewer reads', () => {
    const draws = {
      layers: [],
      flares: [],
      halos: [
        {
          at: [3, 2, 1],
          offset: [0, 0, 4],
          axis: [0, 1, 0],
          size: [2, 6],
          light: [0.1, 0.2, 0.3],
          soft: true,
          part: 2,
        },
      ],
    };
    const { entry } = effectEntry(draws, new Map(), new Map(), [1, 0, 1], 2);
    expect(entry.flares).toEqual([]);
    expect(entry.halos).toEqual([[1, 1, 0, -1, 3, 0.1, 0.2, 0.3, 0, 1, 0, 0, 0, 0, 2, 0, 2, 1]]);
    const bare = effectEntry({ layers: [], flares: [] }, new Map(), new Map(), [0, 0, 0], 1);
    expect(bare.entry).not.toHaveProperty('halos');
  });
});

describe('halos on a moving part', () => {
  it('go with the riders, under their own list', () => {
    const halo = {
      at: [1, 0, 0],
      offset: [0, 0, 0],
      axis: [0, 0, 1],
      size: [1, 1],
      light: [1, 1, 1],
      part: 3,
    };
    const picked = gatherRiders({
      effects: { a__b: { layers: [], flares: [], halos: [halo] } },
      frames: { a: { centre: [0, 0, 0], size: 1 } },
    });
    const { riders } = riderEntries(picked, new Map(), new Map(), () => 0);
    expect(riders.a__b.halos).toEqual([[1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 3, 1]]);
    expect(riders.a__b.flares).toEqual([]);
  });
});

describe('a part of a colour', () => {
  it('writes only the channel named, by either spelling', () => {
    const target = { color: [1, 1, 1, 1] };
    write(target, 'color.a', 0.5, 1, [0, 0, 0, 0]);
    expect(target.color).toEqual([1, 1, 1, 0.5]);
  });
});

const textured = (effectFilePath, names, over = {}) => ({
  effectFilePath,
  resources: names.map((name) => ({ name, resourcePath: `res:/${name}.dds` })),
  ...over,
});
const vector = (name, value) => ({ class: 'Tr2Vector4Parameter', name, value });
const FX_V5 = 'res:/graphics/effect/managed/space/spaceobject/v5/fx/fxv5.fx';
const meshWith = (list, effect) => ({
  class: 'EveChildMesh',
  mesh: { geometryResPath: 'res:/geo.gr2', [list]: [{ effect }] },
});

describe('fxv5', () => {
  const effect = textured(FX_V5, ['Layer1Map', 'Layer2Map', 'LayerMaskMap'], {
    parameters: [vector('BaseColor', [1, 0.5, 0, 1]), vector('FresnelFactors', undefined)],
    constParameters: [{ name: 'Layer1Transform', value: [2, 3, 0.25, 0.5] }],
  });

  it('is an added layer of two maps and a mask, its transforms offset first', () => {
    const [drawn] = effectDraws(meshWith('additiveAreas', effect)).layers;
    expect(drawn).toMatchObject({
      later: true,
      twoSided: true,
      perVertex: false,
      color: [1, 0.5, 0],
      fresnel: [1, 1, 1],
      maps: ['res:/Layer1Map.dds', 'res:/Layer2Map.dds', 'res:/LayerMaskMap.dds'],
    });
    expect(drawn.transforms[0]).toEqual([0.25, 0.5, 2, 3]);
    expect(drawn.scrolls[0]).toEqual([1, 1, 0, 0]);
  });

  it('adds light in a transparent area too, one face only', () => {
    const [drawn] = effectDraws(meshWith('transparentAreas', effect)).layers;
    expect(drawn.alpha).toBeUndefined();
    expect(drawn.twoSided).toBe(false);
  });
});

describe('ubershader4layer', () => {
  const effect = textured(
    `${FX}ubershader4layer.fx`,
    ['DiffuseMap1', 'DiffuseMap2', 'DiffuseMap3', 'DiffuseMap4', 'MaskMap1', 'MaskMap2'],
    {
      parameters: [
        vector('DiffuseColor1', [0, 0, 0, 1]),
        vector('DiffuseColor2', [0.5, 0, 0, 0.75]),
        vector('FresnelFactors2', [0.3, -3, 0, 0]),
      ],
    }
  );

  it('adds its two halves as two layers', () => {
    const { layers } = effectDraws(meshWith('additiveAreas', effect));
    expect(layers.map(({ maps, fresnel, perVertex }) => [maps, fresnel, perVertex])).toEqual([
      [
        ['res:/DiffuseMap1.dds', 'res:/DiffuseMap2.dds', 'res:/MaskMap1.dds'],
        [1, 1, 0],
        true,
      ],
      [
        ['res:/DiffuseMap3.dds', 'res:/DiffuseMap4.dds', 'res:/MaskMap2.dds'],
        [0.3, -3, 0],
        true,
      ],
    ]);
  });

  it('blends both halves in one layer, each with its own alpha', () => {
    const draws = effectDraws(meshWith('transparentAreas', effect));
    expect(draws.layers).toHaveLength(1);
    expect(draws.layers[0]).toMatchObject({ alpha: 1, second: { alpha: 0.75 } });
    expect(effectTextures([draws]).every((map) => map.endsWith('#alpha'))).toBe(true);
    expect(effectTextures([draws])).toHaveLength(6);
  });
});

describe('the unlit PHONG variation', () => {
  const phong = (color) =>
    textured(`${FX}ubershader.fx`, ['DiffuseMap1', 'MaskMap'], {
      options: [
        ['VARIATION', 'PHONG'],
        ['DIFFUSE_MAP_COUNT', 'ONE'],
      ],
      constParameters: [{ name: 'DiffuseColor', value: color }],
    });

  it('darkens like any blended layer when its colour is black, as the sun gives it none', () => {
    const { layers } = effectDraws(meshWith('transparentAreas', phong([0, 0, 0, 0.9])));
    expect(layers[0]).toMatchObject({ alpha: 0.9, color: [0, 0, 0], later: true });
  });

  it('is left out when it has a colour the sun would light', () => {
    expect(effectDraws(meshWith('transparentAreas', phong([1, 0, 0, 1]))).skipped).toEqual([
      'the shader option VARIATION=PHONG',
    ]);
  });
});

describe('ubershaderquad', () => {
  const hung = (node) => ({ class: 'EveChildContainer', objects: [node] });
  const quad = (over = {}) => hung({
    class: 'EveChildQuad',
    scaling: [4, 2, 1],
    color: [1, 0.5, 0, 0.8],
    brightness: 3,
    effect: textured(`${FX}ubershaderquad.fx`, ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'], {
      constParameters: [{ name: 'FresnelFactors', value: [0.05, 1, 0, 0] }],
    }),
    ...over,
  });

  it('is a flat blended layer on the ship, seen from one side at one light', () => {
    const [drawn] = effectDraws(quad()).layers;
    expect(drawn).toMatchObject({
      mesh: '#quad',
      later: true,
      twoSided: false,
      alpha: 0.8,
      color: [1, 0.5, 0],
      fresnel: [0, 3, 0],
    });
    expect(drawn.frame.slice(0, 12)).toEqual([4, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0]);
    expect(quadMesh().indices).toEqual([0, 2, 1, 0, 3, 2]);
  });

  it('draws nothing at no alpha, and names a mirrored one', () => {
    expect(effectDraws(quad({ color: [1, 1, 1, 0] })).layers).toEqual([]);
    expect(effectDraws(quad({ scaling: [-4, 2, 1] })).skipped).toEqual(['a mirrored quad']);
  });
});

describe('flarequadsoft', () => {
  const soft = { class: 'EveChildQuad', effect: { effectFilePath: `${FX}flarequadsoft.fx` } };

  it('is written under its own key, flagged for the softer glare', () => {
    const draws = effectDraws({ ...soft, color: [1, 0, 0, 1] });
    expect(draws.turned[0].gentle).toBe(true);
    const { entry } = effectEntry(draws, new Map(), new Map(), [0, 0, 0], 1);
    expect(entry.flares).toEqual([]);
    expect(entry.turned).toBeUndefined();
    expect(entry.gleams).toHaveLength(1);
    expect(entry.gleams[0]).toHaveLength(20);
    expect(entry.gleams[0].slice(16)).toEqual([0, 0, 1, 1]);
  });
});

describe('quadglassv5', () => {
  const effect = textured(
    'res:/graphics/effect/managed/space/spaceobject/v5/quad/quadglassv5.fx',
    ['NormalMap', 'MaterialMap', 'PaintMaskMap', 'RoughnessMap', 'GlowMap'],
    {
      options: [['SPACE_OBJECT_TRANSPARENCY', 'SOT_TRANSPARENT']],
      constParameters: [
        { name: 'Mtl2DiffuseColor', value: [0.5, 0.25, 0, 1] },
        { name: 'Mtl3Gloss', value: [0.7, 0, 0, 0] },
      ],
    }
  );

  it('is glass with its four materials in a transparent area', () => {
    const [drawn] = effectDraws(meshWith('transparentAreas', effect)).layers;
    expect(drawn).toMatchObject({
      later: true,
      alpha: 1,
      maps: ['res:/NormalMap.dds', 'res:/MaterialMap.dds', 'res:/PaintMaskMap.dds'],
    });
    expect(drawn.glass).toMatchObject({
      maps: ['res:/RoughnessMap.dds', 'res:/GlowMap.dds'],
      gloss: [0.4, 0.4, 0.7, 0.4],
      glow: [1, 1, 1],
    });
    expect(drawn.glass.diffuse.slice(3, 6)).toEqual([0.5, 0.25, 0]);
  });

  it('adds its light in an additive area', () => {
    const { layers, skipped } = effectDraws(meshWith('additiveAreas', effect));
    expect(skipped).toEqual([]);
    expect(layers[0]).toMatchObject({ shaded: true });
    expect(layers[0].alpha).toBeUndefined();
  });
});

describe('a mesh a few millionths of the hull across', () => {
  it('keeps its shape, for a frame scales it up', () => {
    const vertices = [-2, 2, 3].map((x) => ({
      position: [x / 1000, 0, 0],
      normal: [0, 0, 1],
      uv: [0, 0],
    }));
    const mesh = { vertices, indices: [0, 1, 2], groups: [[0, 1]] };
    const { entry } = effectEntry(
      { layers: [layer({ mesh: 'm', first: 0, count: 1 })], flares: [] },
      new Map([['m', mesh]]),
      FILES,
      [0, 0, 0],
      1234
    );
    expect(entry.meshes[0].vertices[0]).toBeCloseTo(-2 / 1000 / 1234, 10);
  });
});

describe('a distortion area', () => {
  const haze = (over = {}) => ({
    effect: {
      effectFilePath: `${FX}ubershaderdistortion.fx`,
      constParameters: [{ name: 'DistortionFactors', value: [8, 0, 1, 1.5] }],
      parameters: [vector('FresnelFactors', [1, 0.5, 0, 0])],
      resources: [
        { name: 'NormalMap1', resourcePath: 'res:/n.dds' },
        { name: 'MaskMap', resourcePath: 'res:/m.dds' },
      ],
      ...over,
    },
  });
  const drawn = (area) => effectDraws(meshWith('distortionAreas', area.effect), {});

  it('is drawn with the maps and factors its shader is given, apart from the layers', () => {
    const { layers, distortion, skipped } = drawn(haze());
    expect(layers).toEqual([]);
    expect(skipped).toEqual([]);
    expect(distortion).toHaveLength(1);
    expect(distortion[0]).toMatchObject({
      maps: ['res:/n.dds', 'res:/m.dds'],
      factors: [8, 0, 1, 1.5],
      fresnel: [1, 0.5, 0],
      transforms: [
        [0, 0, 1, 1],
        [0, 0, 1, 1],
      ],
    });
  });

  it('is left out when it bends nothing, and named when another shader draws it', () => {
    const none = haze({ constParameters: [{ name: 'DistortionFactors', value: [0, 0, 1, 1] }] });
    expect(drawn(none).distortion).toEqual([]);
    expect(drawn(haze({ effectFilePath: `${FX}fx3dv5.fx` })).skipped).toEqual([
      `the shader ${FX}fx3dv5.fx in a distortion area`,
    ]);
  });

  it('is written under its own key with a tangent frame on each vertex', () => {
    const draws = drawn(haze());
    const vertex = {
      position: [2, 0, 0],
      normal: [0, 0, -1],
      tangent: [-1, 0, 0],
      binormal: [0, 1, 0],
      uv: [1, 0],
    };
    const meshes = new Map([
      [draws.distortion[0].mesh, { vertices: [vertex], indices: [0, 0, 0], groups: [[0, 1]] }],
    ]);
    const files = new Map([
      ['res:/n.dds', 'n.webp'],
      ['res:/m.dds', 'm.webp'],
    ]);
    const { entry } = effectEntry(draws, meshes, files, [0, 0, 0], 2);
    expect(entry.layers).toEqual([]);
    expect(entry.meshes).toEqual([]);
    expect(entry.distortion.meshes[0].vertices).toEqual([1, 0, 0, 0, 0, -1, -1, 0, 0, 0, 1, 0, 1, 0]);
    expect(entry.distortion.layers[0]).toMatchObject({
      mesh: 0,
      first: 0,
      count: 3,
      maps: ['n.webp', 'm.webp'],
      factors: [8, 0, 1, 1.5],
    });
    expect(entryVertices(entry)).toBe(0);
  });
});

describe('the ship in flight', () => {
  const play = (rangeName) => ({
    class: 'Tr2ActionPlayCurveSet',
    curveSetName: 'ShipStandard',
    rangeName,
  });
  const controller = {
    variables: [{ name: 'IsWarping' }],
    stateMachines: [
      {
        startState: {
          name: 'normal',
          transitions: [{ name: 'entering', condition: 'IsWarping != 0' }],
          actions: [play('NormalLoop')],
        },
        states: [
          {
            name: 'entering',
            transitions: [
              { name: 'warp', condition: 'IsAnimationPlaying("") == 0 && StateTime() > 1' },
            ],
          },
          { name: 'warp', actions: [play('Warp')] },
        ],
      },
    ],
  };

  it('walks on to the warp state, and plays nothing of it at speed alone', () => {
    const ranges = (held) => restActions(controller, held).map(({ action }) => action.rangeName);
    expect(ranges(IN_WARP)).toEqual(['Warp', 'NormalLoop']);
    expect(ranges(AT_SPEED)).toEqual(['NormalLoop', 'NormalLoop']);
    expect(ranges()).toEqual(['NormalLoop']);
  });

  it('measures how far a sample is from the start state to the end state', () => {
    expect(progressOf([1, 0], [0, 2], [0.75, 0.5])).toBe(0.25);
    expect(progressOf([1], [1], [1])).toBeNull();
    expect(progressOf([1], [2], [1, 2])).toBeNull();
  });
});

const special = (name, parameters, resources, over = {}) => ({
  effect: {
    effectFilePath: `res:/graphics/effect/managed/space/specialfx/${name}.fx`,
    constParameters: parameters.map(([key, value]) => ({ name: key, value })),
    resources: resources.map(([key, resourcePath]) => ({ name: key, resourcePath })),
    ...over,
  },
});
const areaMesh = (list, area) => ({
  class: 'EveChildMesh',
  mesh: { geometryResPath: 'res:/geo.gr2', [list]: [area] },
});

describe('cube map layers', () => {
  const cube = special(
    'ubershadercube',
    [
      ['DiffuseColor', [0.1, 0.2, 0.3, 0.5]],
      ['ScaleAlongNormal', [3, 2, 1, 0]],
    ],
    [
      ['DiffuseMap1', 'res:/a.dds'],
      ['DiffuseMap2', 'res:/b.dds'],
      ['MaskMap', 'res:/m.dds'],
      ['MainCubeMap', 'res:/c.dds'],
    ]
  );

  it('keeps the six faces and how far the maps bend the normal', () => {
    const [layer] = effectDraws(areaMesh('additiveAreas', cube)).layers;
    expect(layer.cube.warp).toEqual([3, 2, 1]);
    expect(layer.cube.maps).toEqual([0, 1, 2, 3, 4, 5].map((face) => `res:/c.dds#cube${face}`));
    expect(layer).toMatchObject({ color: [0.1, 0.2, 0.3], later: true });
    expect(layer.alpha).toBeUndefined();
  });

  it('blends a transparent area by the diffuse alpha', () => {
    const [layer] = effectDraws(areaMesh('transparentAreas', cube)).layers;
    expect(layer.alpha).toBe(0.5);
  });
});

describe('3D texture layers', () => {
  const volume = (options, factors = [1, 2, 0, 0]) =>
    special(
      'fx3dv5',
      [
        ['FresnelFactors', factors],
        ['Layer1Transform', [2, 0, 0, 0]],
        ['Layer3Center', [0, 4, 0, 0]],
      ],
      [
        ['LayerAllMap', 'res:/v.dds'],
        ['LayerMaskMap', 'res:/m.dds'],
      ],
      options ? { options } : {}
    );

  it('lays the mask round a centre unless the file asks for the mesh uv', () => {
    const [round] = effectDraws(areaMesh('additiveAreas', volume())).layers;
    expect(round.volume).toMatchObject({ maps: ['res:/v.dds#volume'], center: [0, 4, 0] });
    expect(round.transforms[0]).toEqual([2, 0, 0, 0]);
    const uv = volume([['MASK_TYPE', 'UV_MASK_TYPE']]);
    expect(effectDraws(areaMesh('additiveAreas', uv)).layers[0].volume.center).toEqual([]);
  });

  it('drops one whose edge factor gives no light', () => {
    expect(effectDraws(areaMesh('additiveAreas', volume(null, [1, 0, 0, 0]))).layers).toEqual([]);
  });
});
