import { describe, expect, it } from 'vitest';
import {
  hazeLights,
  hullLights,
  spotLightEntry,
  spotlightLights,
  spriteLights,
  EVERY_LIGHT_CAP,
  EVERY_PROFILE_CAP,
  MAX_LIGHT_PROFILES,
  moreLightLists,
  pickPointLights,
  pointLightEntry,
  planeLightEntry,
  planeLights,
  POINT_LIGHT_CAP,
  POINT_LIGHT_FLOOR,
  PROFILE_SAMPLES,
  profileSamples,
  restLights,
  rideOf,
  rides,
  unflownProblems,
  joinedWave,
  waveOf,
  wavesEntry,
} from './hologramPointLights.mjs';
import { factionColorSet } from './hologramSkins.mjs';
import { signalAt } from '../../src/signals.ts';
import * as viewer from '../../src/pointLights';

const scalar = (name, ...points) => ({
  class: 'Tr2CurveScalar',
  name,
  keys: points.map(([time, value]) => ({
    time,
    value,
    leftTangent: 0,
    rightTangent: 0,
    interpolation: 1,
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
const point = (over = {}) => ({
  class: 'Tr2PointLight',
  position: [0, 0, 0],
  radius: 10,
  color: [1, 0.5, 0.25, 1],
  brightness: 2,
  ...over,
});
const container = (over = {}) => ({ class: 'EveChildContainer', ...over });
const LOOP = [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'NormalLoop' }];
const close = (values, expected) =>
  values.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4));

describe('restLights', () => {
  it('gives a still light its colour times its brightness and its radius, placed in the hull', () => {
    const root = container({
      objects: [
        container({
          translation: [1, 2, 3],
          rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
          lights: [point({ position: [4, 0, 0] })],
        }),
      ],
    });
    const { lights, skipped } = restLights(root, { translation: [10, 0, 0] });
    expect(skipped).toEqual([]);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [11, 6, 3]);
    expect(lights[0].radius).toBeCloseTo(10);
    close(lights[0].light, [20, 10, 5]);
  });

  it("takes a light's own inner radius, none by default, whatever scales it", () => {
    const root = (over) => container({ objects: [container({ lights: [point(over)] })] });
    const inner = (over) => restLights(root(over), { scaling: [3, 3, 3] }).lights[0].inner;
    expect(inner({ innerRadius: 4 })).toBeCloseTo(0.4);
    expect(inner({})).toBeUndefined();
  });

  it('halves a flickering light by its noise, and widens it with the frame it sits in', () => {
    const root = container({
      scaling: [2, 2, 2],
      lights: [point({ noiseAmplitude: 0.25 })],
    });
    const [{ radius, light }] = restLights(root, { scaling: [3, 3, 3] }).lights;
    expect(radius).toBe(30);
    close(light, [2 * 0.125 * 30, 0.125 * 30, 0.5 * 0.125 * 30]);
  });

  it('colours a light by the faction colour it is bound to, and holds a pulse at its mean', () => {
    const light = point({ color: [9, 9, 9, 1], brightness: 9 });
    const pulse = scalar('pulse', [0, 0], [1, 1], [2, 1], [3, 0], [4, 0]);
    const inherit = { class: 'EveChildInheritProperties' };
    const root = container({
      lights: [light],
      curveSets: [
        {
          name: 'play_start',
          bindings: [
            { ...bind(inherit, light, 'color', { scale: 0.5 }), sourceAttribute: 'Reactor' },
          ],
        },
        {
          name: 'NormalLoop',
          playOnLoad: false,
          curves: [pulse],
          bindings: [bind(pulse, light, 'brightness', { scale: 8 })],
        },
        {
          name: 'Warp',
          playOnLoad: false,
          bindings: [bind(scalar('off', [0, 0]), light, 'brightness')],
        },
      ],
    });
    const [lit] = restLights(root, {}, LOOP, { Reactor: [2, 4, 6] }).lights;
    close(lit.light, [1 * 4 * 10, 2 * 4 * 10, 3 * 4 * 10]);
    expect(light.brightness).toBe(9);
    expect(restLights(root, {}, [], { Reactor: [2, 4, 6] }).lights[0].light[0]).toBeCloseTo(90);
  });

  it('weighs a colour that changes with the pulse by the brightness it has then', () => {
    const light = point();
    const level = scalar('level', [0, 0], [1, 0], [1, 2], [2, 2]);
    const red = scalar('r', [0, 0], [1, 0], [1, 1], [2, 1]);
    const hue = { class: 'Tr2CurveColor', r: red, g: scalar('g', [0, 1]), b: scalar('b', [0, 0]) };
    const root = container({
      lights: [light],
      curveSets: [
        {
          name: 'NormalLoop',
          playOnLoad: false,
          curves: [level, hue],
          bindings: [bind(level, light, 'brightness'), bind(hue, light, 'color')],
        },
      ],
    });
    const [lit] = restLights(root, {}, LOOP).lights;
    expect(lit.light[0]).toBeCloseTo(10, 0);
    expect(lit.light[1]).toBeCloseTo(10, 0);
    expect(lit.light[2]).toBe(0);
  });

  it('plays a curve another set owns over the time that set plays it', () => {
    const [left, right] = [point(), point()];
    const pulse = scalar('pulse', [0, 0], [2, 2]);
    const loop = (light, curves) => ({
      name: 'NormalLoop',
      playOnLoad: false,
      curves,
      bindings: [bind(pulse, light, 'brightness')],
    });
    const root = container({
      objects: [
        container({ lights: [left], curveSets: [loop(left, [pulse])] }),
        container({ lights: [right], curveSets: [loop(right)] }),
      ],
    });
    const lights = restLights(root, {}, LOOP).lights;
    expect(lights[0].light[0]).toBeCloseTo(10);
    expect(lights[1].light).toEqual(lights[0].light);
  });

  it('does not widen the light of a lamp that says its brightness is not scaled', () => {
    const root = container({ lights: [point({ scaleBrightness: false })] });
    const [lit] = restLights(root).lights;
    expect(lit.radius).toBeCloseTo(10);
    close(lit.light, [2, 1, 0.5]);
  });

  it('leaves out every light of a file with a curve set or a binding it could not read', () => {
    const UNREAD = 'a light driven by a part of its file that is not read';
    const lamp = point();
    const lit = (curveSets) =>
      restLights(container({ lights: [lamp], objects: [container({ curveSets })] }), {}, LOOP);
    expect(lit([{ class: 'TriCurveSet', unread: true }])).toEqual({
      lights: [],
      skipped: [UNREAD],
    });
    const set = (bindings) => ({ class: 'TriCurveSet', name: 'NormalLoop', curves: [], bindings });
    expect(lit([set([{ class: 'TriValueBinding', unread: true }])]).skipped).toEqual([UNREAD]);
    expect(lit([set([null])]).lights).toHaveLength(1);
  });

  it('leaves out a light that a binding with no source writes to, and keeps the others', () => {
    const lamp = point();
    const other = point({ position: [5, 0, 0] });
    const root = container({
      lights: [lamp, other],
      curveSets: [
        {
          class: 'TriCurveSet',
          name: 'NormalLoop',
          bindings: [bind(undefined, lamp, 'brightness')],
        },
      ],
    });
    const { lights, skipped } = restLights(root, {}, LOOP);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [5, 0, 0]);
    expect(skipped).toEqual(['a light driven by a part of its file that is not read']);
  });

  it('leaves out a light that is dark, hidden or on a part that turns to the camera', () => {
    const root = container({
      objects: [
        container({ lights: [point({ brightness: 0 })] }),
        container({ lights: [point({ radius: 0 })] }),
        container({ display: false, lights: [point()] }),
        container({ display: 0, lights: [point()] }),
        container({
          transformModifiers: [{ class: 'EveChildModifierHalo' }],
          objects: [container({ lights: [point()] })],
        }),
        container({ transformModifiers: [{ class: 'EveChildModifierHalo' }] }),
      ],
    });
    expect(restLights(root)).toEqual({ lights: [], skipped: ['a light on a part that turns'] });
  });

  it('aims a lamp with a light profile along its turn, through the frame it sits in', () => {
    const lamp = point({ rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2], lightProfilePath: 'p.dds' });
    const [lit] = restLights(container({ lights: [lamp] }), { scaling: [2, 2, 2] }).lights;
    close(lit.aim, [0, -1, 0]);
    expect(lit.profile).toBe('p.dds');
    const [plain] = restLights(container({ lights: [point({ rotation: [0, 1, 0, 0] })] })).lights;
    expect(plain).not.toHaveProperty('aim');
  });

  it('takes a light the ship steers as the rest state left it, once that state is settled', () => {
    const lamp = point({ lightProfilePath: 'p.dds' });
    const other = point({ position: [5, 0, 0] });
    const steer = (light) => ({
      class: 'Tr2ActionAnimateCurveSet',
      value: 'ActivationStrength',
      curveSet: { bindings: [bind(scalar('c', [0, 4]), light, 'brightness')] },
    });
    const root = container({
      controllers: [{ stateMachines: [{ states: [{ actions: [steer(lamp), steer(other)] }] }] }],
      lights: [lamp, other],
    });
    const driven = 'a light driven by what the ship does';
    expect(restLights(root)).toEqual({ lights: [], skipped: [driven] });
    const settled = restLights(root, {}, [], {}, undefined, true);
    expect(settled.lights.map(({ profile }) => profile)).toEqual(['p.dds', undefined]);
    expect(settled.skipped).toEqual([]);
  });

  it('takes a faction light its colour from the faction, thinned, as a point or a spotlight', () => {
    const lamp = point({ class: 'Tr2FactionLight', factionColor: 1, outerAngle: 60 });
    delete lamp.color;
    const colors = factionColorSet({ Secondary: [0.5, 0.25, 0] });
    const root = container({ lights: [lamp, { ...lamp, isSpotlight: true, saturation: 0 }] });
    const [round, spot] = restLights(root, {}, [], colors).lights;
    close(round.light, [10, 5, 0]);
    expect(round).not.toHaveProperty('spread');
    expect(spot.spread[0]).toBeCloseTo(0.5, 4);
    expect(new Set(spot.light.map((value) => value.toFixed(3))).size).toBe(1);
  });

  it('leaves out a light that has no colour, or that only lights particles', () => {
    const bare = point();
    delete bare.color;
    const root = container({ lights: [bare, point({ flags: 2 }), point({ flags: 3 })] });
    expect(restLights(root)).toMatchObject({ lights: [{ radius: 10 }], skipped: [] });
  });

  it('gives a spotlight its aim, its half angles in degrees as cosines, and its profile', () => {
    const lamp = point({
      class: 'Tr2SpotLight',
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      outerAngle: 60,
      innerAngle: 45,
      lightProfilePath: 'p.dds',
    });
    const { lights, skipped } = restLights(container({ lights: [lamp] }));
    expect(skipped).toEqual([]);
    close(lights[0].aim, [1, 0, 0]);
    close(lights[0].spread, [0.5, Math.SQRT1_2]);
    expect(lights[0].profile).toBe('p.dds');
  });

  it('names what it cannot settle and keeps the lights it can', () => {
    const [bound, boned, tinted, driven, odd] = [1, 2, 3, 4, 5].map(() => point());
    boned.boneIndex = 2;
    const scale = bind(scalar('one', [0, 1]), driven, 'brightness');
    const root = container({
      lights: [
        point(),
        bound,
        boned,
        tinted,
        driven,
        odd,
        { unread: true },
      ],
      objects: [{ class: 'EveChildParticleSystem', unread: true }],
      curveSets: [
        {
          name: 'play_start',
          bindings: [
            bind({ unread: true }, bound, 'brightness'),
            {
              ...bind({ class: 'EveChildInheritProperties' }, tinted, 'color'),
              sourceAttribute: 'Hull',
            },
            scale,
            bind({ class: 'Tr2CurveScalarExpression', expression: 'random(0, 1)' }, odd, 'brightness'),
          ],
        },
      ],
      controllers: [
        {
          variables: [{ name: 'Strength', defaultValue: 1 }],
          stateMachines: [
            {
              states: [
                {
                  name: 'on',
                  actions: [
                    {
                      class: 'Tr2ActionAnimateCurveSet',
                      value: 'Strength',
                      curveSet: { bindings: [bind(scalar('s', [0, 1]), scale, 'scale')] },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    const { lights, skipped } = restLights(root, {}, [], {});
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual(
      [
        'a light on a moving part',
        'a light driven by a part of its file that is not read',
        'a light driven by what the ship does',
        'a light it could not read',
        'a light of the colour Hull, which no faction has',
        'a light driven by a Tr2CurveScalarExpression',
        'whatever a part of its file that is not read lights',
      ].toSorted()
    );
  });
});

const hazeSet = (over = {}) => ({
  class: 'EveSOFDataHullHazeSet',
  items: [
    {
      position: [0, 10, 100],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      scaling: [2, 5, 3],
      colorType: 12,
      lights: [{ translation: [0, 0, 4], intensity: 8, outerScaleMultiplier: 3 }, {}],
    },
  ],
  ...over,
});

describe('lights on a moving part', () => {
  const colors = factionColorSet({ Hull: [1, 1, 1], Primary: [1, 1, 1] });
  const states = ['still', 'moving', 'moving'];
  const parts = [0, 6, 0];

  it('tags a child light, or one under a node on a bone, with the part it rides', () => {
    const root = container({
      lights: [point({ boneIndex: 1 }), point({ boneIndex: 2 })],
      objects: [
        container({
          transformModifiers: [{ class: 'EveChildModifierAttachToBone', boneIndex: 1 }],
          lights: [point()],
        }),
      ],
    });
    const { lights, skipped } = restLights(root, {}, [], colors, states, false, parts);
    expect(lights.map((lit) => lit.part)).toEqual([6, 6]);
    expect(skipped).toEqual(['a light on a moving part']);
  });

  it('keeps a light still when its bone is past the mesh list, as the engine does', () => {
    const root = container({ lights: [point({ boneIndex: 3 })] });
    const { lights, skipped } = restLights(root, {}, [], colors, states, false, parts);
    expect(lights.map((lit) => lit.part)).toEqual([undefined]);
    expect(skipped).toEqual([]);
  });

  it('tags a light under a node off the ship frame with the derived part for that frame', () => {
    const asked = [];
    const derivable = [...parts];
    derivable.derive = (part) => {
      asked.push(part);
      return part + 10;
    };
    const root = container({
      objects: [
        container({
          translation: [0, 0, 5],
          transformModifiers: [{ class: 'EveChildModifierAttachToBone', boneIndex: 1 }],
          lights: [point()],
        }),
      ],
    });
    const { lights, skipped } = restLights(root, {}, [], colors, states, false, derivable);
    expect(lights.map((lit) => lit.part)).toEqual([16]);
    expect(lights[0].at).toEqual([0, 0, 5]);
    expect(asked).toEqual([6]);
    expect(skipped).toEqual([]);
    const plain = restLights(root, {}, [], colors, states, false, parts);
    expect(plain.lights).toEqual([]);
    expect(plain.skipped).toEqual(['a light on a part that turns']);
  });

  it('places a light under a node with an SRT modifier by that modifier, and keeps it still', () => {
    const root = container({
      objects: [
        container({
          transformModifiers: [
            { class: 'EveChildModifierSRT', translation: [0, 0, 3] },
            { class: 'EveChildModifierSRT' },
          ],
          lights: [point()],
        }),
      ],
    });
    const { lights, skipped } = restLights(root, {}, [], colors, states, false, parts);
    expect(lights.map((lit) => lit.at)).toEqual([[0, 0, 3]]);
    expect(lights[0].part).toBeUndefined();
    expect(skipped).toEqual([]);
  });

  it('tags haze, sprite and spotlight lights on a moving part with that part', () => {
    const haze = hazeLights(
      [
        {
          items: [
            { boneIndex: 1, lights: [{}] },
            { boneIndex: 2, lights: [{}] },
          ],
        },
      ],
      colors,
      ['primary'],
      states,
      parts
    );
    expect(haze.lights.map((lit) => lit.part)).toEqual([6]);
    expect(haze.skipped).toEqual(['a haze light on a moving part']);
    const sprites = spriteLights(
      [{ skinned: true, items: [{ boneIndex: 1, light: {} }] }],
      colors,
      ['primary'],
      states,
      parts
    );
    expect(sprites.lights.map((lit) => lit.part)).toEqual([6]);
    const spots = spotlightLights(
      [
        {
          skinned: true,
          items: [
            {
              boneIndex: 1,
              transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1],
              coneIntensity: [1],
              light: {},
            },
          ],
        },
      ],
      { ...colors, PrimarySpotlight: [1, 1, 1] },
      ['primary'],
      states,
      parts
    );
    expect(spots.lights.map((lit) => lit.part)).toEqual([6]);
  });
});

describe('hazeLights', () => {
  const colors = factionColorSet({ Hull: [1, 0.5, 0], Primary: [0, 0, 2] });

  it('places each light of a shown haze set, as wide as its item and coloured by the faction', () => {
    const { lights, skipped } = hazeLights([hazeSet()], colors, ['primary']);
    expect(skipped).toEqual([]);
    close(lights[0].at, [4, 10, 100]);
    expect(lights[0].radius).toBe(15);
    close(lights[0].light, [8 * 15, 4 * 15, 0]);
    close(lights[1].at, [0, 10, 100]);
    expect(lights[1].radius).toBe(10);
    close(lights[1].light, [10, 5, 0]);
  });

  it('uses the primary colour and the primary group when the file names none', () => {
    const bare = { items: [{ lights: [{}] }] };
    expect(hazeLights([bare], colors, ['primary']).lights[0].light).toEqual([0, 0, 4]);
    expect(hazeLights([hazeSet({ visibilityGroup: 'fx' })], colors, ['primary']).lights).toEqual(
      []
    );
    expect(hazeLights([hazeSet({ visibilityGroup: 'fx' })], colors, ['fx']).lights).toHaveLength(2);
  });

  it('dims a light that follows the engines to their idle level', () => {
    const lit = (over) =>
      hazeLights([{ items: [{ lights: [{}], ...over }] }], colors, ['primary']).lights[0];
    close(
      lit({ boosterGainInfluence: true }).light,
      lit({}).light.map((value) => value / 2)
    );
  });

  it('keeps the brightness whole and hands on the glowing core as a share of the reach', () => {
    const lit = (light) =>
      hazeLights([{ items: [{ lights: [light] }] }], colors, ['primary']).lights[0];
    expect(lit({ innerScaleMultiplier: 0.85, outerScaleMultiplier: 0.9 }).inner).toBeCloseTo(
      0.85 / 0.9
    );
    expect(lit({}).inner).toBe(0.5);
    close(lit({ innerScaleMultiplier: 2 }).light, lit({}).light);
  });

  it("thins a light's colour by its own saturation", () => {
    const [plain, grey] = [{}, { saturation: 0 }].map(
      (light) =>
        hazeLights([{ items: [{ colorType: 12, lights: [light] }] }], colors, ['primary']).lights[0]
    );
    expect(new Set(plain.light).size).toBe(3);
    expect(new Set(grey.light.map((value) => value.toFixed(4))).size).toBe(1);
  });

  it('names the lights it leaves out', () => {
    const item = (over, light = {}) => ({ colorType: 12, lights: [light], ...over });
    const { lights, skipped } = hazeLights(
      [
        {
          items: [
            item({ boneIndex: 3 }),
            item({ colorType: 14 }),
            item({ unreadable: true }),
            item({ boneIndex: 0xffffffff }),
            undefined,
          ],
        },
        { unreadable: true },
      ],
      colors,
      ['primary']
    );
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual([
      'a haze light it could not read',
      'a haze light on a moving part',
    ]);
  });
});

describe('pointLightEntry', () => {
  const lit = (level, x = 0) => ({ at: [x, 0, 0], radius: 10, light: [level, 0, level / 2] });

  it('writes each light in hull units, brightest first', () => {
    expect(pointLightEntry([lit(1, 30), lit(4, 10)], [10, 0, 0], 20).entry).toEqual([
      0, 0, 0, 0.5, 4, 0, 2, 1, 0, 0, 0.5, 1, 0, 0.5,
    ]);
  });

  it('joins lights that share a place and a reach into one', () => {
    expect(pointLightEntry([lit(1, 5), lit(2, 5), lit(2, 6)], [0, 0, 0], 1).entry).toEqual([
      5, 0, 0, 10, 3, 0, 1.5, 6, 0, 0, 10, 2, 0, 1,
    ]);
  });

  const row = (levels) => levels.map((level, x) => lit(level, x));
  const kept = (levels) => {
    const { entry, dropped } = pointLightEntry(row(levels), [0, 0, 0], 1);
    return [entry.length / 7, dropped];
  };

  const run = (level, count) => Array.from({ length: count }, () => level);

  it('keeps the brightest the ring has room for and counts the rest', () => {
    expect(kept([...run(9, POINT_LIGHT_CAP - 2), 2, 2, 1])).toEqual([POINT_LIGHT_CAP, 1]);
    expect(kept([3, 2, 1])).toEqual([3, 0]);
  });

  it('drops whole a group of equally bright lights that the cap would cut', () => {
    expect(kept([...run(9, POINT_LIGHT_CAP - 2), 2, 2, 2, 2])).toEqual([POINT_LIGHT_CAP - 2, 4]);
    expect(kept([9, ...run(2, POINT_LIGHT_CAP)])).toEqual([1, POINT_LIGHT_CAP]);
  });

  it('never empties a hull: the brightest group is cut at the cap when it alone passes it', () => {
    const flood = run(5, POINT_LIGHT_CAP + 4);
    expect(kept(flood)).toEqual([POINT_LIGHT_CAP, 4]);
    const { entry } = pointLightEntry(row(flood), [0, 0, 0], 1);
    expect(entry.filter((_, i) => i % 7 === 0)).toEqual(
      Array.from({ length: POINT_LIGHT_CAP }, (_, x) => x)
    );
  });

  it('leaves out a light too faint to show, counted apart from the cap', () => {
    const { entry, dropped, faint } = pointLightEntry(
      row([POINT_LIGHT_FLOOR * 3, POINT_LIGHT_FLOOR, POINT_LIGHT_FLOOR * 0.9, 0.1]),
      [0, 0, 0],
      1
    );
    expect([entry.length / 7, dropped, faint]).toEqual([2, 0, 2]);
  });

  it('weighs faint lights at one place as the one light they add up to', () => {
    const half = lit(POINT_LIGHT_FLOOR * 0.6);
    expect(pointLightEntry([half, half], [0, 0, 0], 1)).toMatchObject({ faint: 0, dropped: 0 });
    expect(pointLightEntry([half], [0, 0, 0], 1)).toEqual({
      entry: [],
      inners: null,
      waves: [],
      dropped: 0,
      faint: 1,
      profiled: 0,
      cones: null,
    });
  });

  it('does not split a mirrored pair that straddles the cap', () => {
    const port = { ...lit(2, 40), at: [400, 3, 0] };
    const starboard = { ...lit(2, 40), at: [40, -3, 0] };
    const brighter = row(run(9, POINT_LIGHT_CAP - 1));
    const { entry, dropped } = pointLightEntry([...brighter, port, starboard], [0, 0, 0], 1);
    expect([entry.length / 7, dropped]).toEqual([POINT_LIGHT_CAP - 1, 2]);
    expect(entry.filter((_, i) => i % 7 === 0)).not.toContain(400);
  });

  it('takes the floor before the cap: a faint light is never counted against the cap', () => {
    const faint = run(POINT_LIGHT_FLOOR / 2, 2);
    const {
      entry,
      dropped,
      faint: tooFaint,
    } = pointLightEntry(row([...run(9, POINT_LIGHT_CAP - 1), ...faint]), [0, 0, 0], 1);
    expect([entry.length / 7, dropped, tooFaint]).toEqual([POINT_LIGHT_CAP - 1, 0, 2]);
    const full = pointLightEntry(row([...run(9, POINT_LIGHT_CAP), ...faint]), [0, 0, 0], 1);
    expect([full.entry.length / 7, full.dropped, full.faint]).toEqual([POINT_LIGHT_CAP, 0, 2]);
  });

  it('caps a hull at what the ring shader takes', () => {
    expect(EVERY_LIGHT_CAP).toBeLessThanOrEqual(viewer.MAX_POINT_LIGHTS);
    expect(EVERY_PROFILE_CAP).toBe(viewer.MAX_LIGHT_PROFILES);
    expect(PROFILE_SAMPLES).toBe(viewer.PROFILE_SAMPLES);
  });

  it('writes the aim and profile of each lamp beside the lights, in the same order', () => {
    const curve = (level) => Array(PROFILE_SAMPLES).fill(level);
    const lamp = (level, profile, aim = [0, -1, 0]) => ({
      ...lit(level, level),
      aim,
      profile,
      curve: curve(level),
    });
    const { entry, cones } = pointLightEntry(
      [lit(5, 50), lamp(9, 'a.dds'), lamp(7, 'b.dds', [1, 0, 0])],
      [0, 0, 0],
      1
    );
    expect(entry.filter((_, i) => i % 7 === 0)).toEqual([9, 7, 50]);
    expect(cones).toEqual({
      aims: [0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1],
      profiles: [curve(9), curve(7)],
    });
    expect(pointLightEntry([lit(5)], [0, 0, 0], 1).cones).toBeNull();
  });

  it('keeps lamps at one place apart when they aim apart', () => {
    const lamp = (aim) => ({ ...lit(4), aim, profile: 'a.dds', curve: [1] });
    expect(pointLightEntry([lamp([0, 1, 0]), lamp([0, -1, 0])], [0, 0, 0], 1).entry).toHaveLength(
      14
    );
  });

  it('leaves out a lamp past the light profiles a hull may carry, and counts it', () => {
    const lamps = Array.from({ length: MAX_LIGHT_PROFILES + 1 }, (_, i) => ({
      ...lit(10 - i, i),
      aim: [0, 0, 1],
      profile: `${i}.dds`,
      curve: [i],
    }));
    const { entry, cones, profiled } = pointLightEntry(lamps, [0, 0, 0], 1);
    expect([entry.length / 7, cones.profiles.length, profiled]).toEqual([
      MAX_LIGHT_PROFILES,
      MAX_LIGHT_PROFILES,
      1,
    ]);
  });
});

describe('moreLightLists', () => {
  const lists = (past, ...pointLights) => ({ archon: { amarr: { past, lights: { pointLights } } } });

  it('names no file for a hull whose lights all fit the released lists', () => {
    expect(moreLightLists(lists(false, 1), lists(false, 1))).toEqual({});
  });

  it('gives every light at rest, and in siege only when siege changes them', () => {
    expect(moreLightLists(lists(true, 1), lists(true, 1))).toEqual({
      archon__amarr: { pointLights: [1] },
    });
    expect(moreLightLists(lists(false, 1), lists(true, 2))).toEqual({
      archon__amarr: { pointLights: [1], siege: { pointLights: [2] } },
    });
  });
});

describe('pickPointLights', () => {
  const reader = {
    lights: async (controllers, item, colors) => {
      if (item.redFilePath === 'broken.red') throw new Error('not a .black file');
      return {
        lights: [{ at: [0, 0, 0], radius: 5, light: colors.Reactor }],
        skipped: item.redFilePath === 'spot.red' ? ['a spot light'] : [],
      };
    },
  };
  const pick = (over = {}) => ({
    sets: [
      { visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] },
      { visibilityGroup: 'fx', items: [{ redFilePath: 'spot.red' }] },
    ],
    haze: [],
    controllers: [],
    centre: [0, 0, 0],
    size: 10,
    ...over,
  });

  it('gives each hull it is handed its lights once for each faction that flies it', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: { hulk: pick(), bare: pick({ sets: [] }) },
      types: [
        ['hulk', 'blue'],
        ['hulk', 'blue'],
        ['hulk', 'orange'],
        ['bare', 'blue'],
      ],
      factionGroups: { blue: ['primary'], orange: ['primary', 'fx'] },
      factionColors: { blue: { Reactor: [0, 0, 3] }, orange: { Reactor: [3, 1, 0] } },
    });
    expect(pointLights).toEqual({
      hulk: {
        blue: [0, 0, 0, 0.5, 0, 0, 3],
        orange: [0, 0, 0, 0.5, 6, 2, 0],
      },
    });
    expect(problems).toEqual(['point lights left out on 1 hulls (hulk): a spot light']);
  });

  it('sorts a spotlight into the spot list, with its profile under a key of its own', async () => {
    const spot = {
      at: [1, 0, 0],
      radius: 5,
      light: [9, 9, 9],
      aim: [0, 0, 1],
      spread: [0.5, 1],
      profile: 'a.dds',
    };
    const { pointLights, spotLights, spotCones, riders } = await pickPointLights({
      reader: {
        lights: async () => ({ lights: [spot, { ...spot, part: 2 }], skipped: [] }),
        profile: async () => [1, 2],
      },
      picks: { hulk: pick() },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: {} },
    });
    expect(pointLights).toEqual({});
    expect(spotLights.hulk.blue).toEqual([0.1, 0, 0, 0.5, 9, 9, 9, 0, 0, 1, 0.5, 1]);
    expect(spotCones.hulk.blue).toEqual({ profiles: [[1, 2]], of: [0] });
    expect(riders.hulk.blue[0]).toMatchObject({ part: 2, curve: [1, 2] });
  });

  it('writes the cones of the lamps whose profile it could read, and names the rest', async () => {
    const lamp = (profile, x) => ({
      at: [x, 0, 0],
      radius: 5,
      light: [9, 9, 9],
      aim: [0, 0, 1],
      profile,
    });
    const { pointLights, pointCones, problems } = await pickPointLights({
      reader: {
        lights: async () => ({
          lights: [lamp('good.dds', 0), lamp('bad.dds', 1)],
          skipped: [],
        }),
        profile: async (path) => {
          if (path === 'bad.dds')
            throw new Error('a light profile that is not a row of 16-bit floats');
          return Array(PROFILE_SAMPLES).fill(1);
        },
      },
      picks: {
        hulk: pick({
          sets: [{ visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] }],
        }),
      },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Reactor: [0, 0, 3] } },
    });
    expect(pointLights.hulk.blue).toHaveLength(7);
    expect(pointCones).toEqual({
      hulk: {
        blue: {
          aims: [0, 0, 1, 0],
          profiles: [Array(PROFILE_SAMPLES).fill(1)],
        },
      },
    });
    expect(problems).toEqual([
      'point lights left out on 1 hulls (hulk): a light profile that is not a row of 16-bit floats',
    ]);
  });

  it("writes a hull's spotlight lights apart from its point lights, for each faction", async () => {
    const spot = {
      transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1],
      colorType: 12,
      coneIntensity: [1],
      light: { intensity: 1 },
    };
    const { pointLights, spotLights } = await pickPointLights({
      reader,
      picks: { hulk: pick({ sets: [], spots: [{ items: [spot] }] }) },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Hull: [1, 1, 1] } },
    });
    expect(pointLights).toEqual({});
    expect(spotLights.hulk.blue).toHaveLength(12);
    expect(spotLights.hulk.blue.slice(0, 7)).toEqual([0, 0, 0, 0.4, 4, 4, 4]);
  });

  it('keeps the released lists at their cap and gives every light beside them', async () => {
    const wave = { offset: 0.5, terms: [['t', 0.25]] };
    const lights = Array.from({ length: POINT_LIGHT_CAP + 6 }, (_, x) => ({
      at: [x, 0, 0],
      radius: 5,
      light: [100 - x, 1, 1],
      ...([3, POINT_LIGHT_CAP + 2].includes(x) ? { wave } : {}),
    }));
    const { pointLights, lightWaves, everyLights } = await pickPointLights({
      reader: { lights: async () => ({ lights, skipped: [] }) },
      picks: { archon: pick({ sets: [pick().sets[0]] }) },
      types: [['archon', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: {} },
    });
    const every = everyLights.archon.blue;
    expect(pointLights.archon.blue).toHaveLength(POINT_LIGHT_CAP * 7);
    expect(every.past).toBe(true);
    expect(every.lights.pointLights).toHaveLength(lights.length * 7);
    expect(every.lights.pointLights.slice(0, POINT_LIGHT_CAP * 7)).toEqual(pointLights.archon.blue);
    expect(lightWaves.archon.blue).toEqual({ points: [[3, 0.5, [['t', 0.25]]]] });
    expect(every.lights.lightWaves).toEqual({
      signals: ['t'],
      points: [
        [3, 0.5, 0, 0.25],
        [POINT_LIGHT_CAP + 2, 0.5, 0, 0.25],
      ],
    });
  });

  it('gives every spotlight of an effect file, with its light profile and glowing core', async () => {
    const lights = Array.from({ length: POINT_LIGHT_CAP + 6 }, (_, x) => ({
      at: [x, 0, 0],
      radius: 5,
      light: [100 - x, 1, 1],
      inner: 0.5,
      aim: [0, 0, 1],
      spread: [0, 1],
      profile: `${x % 2}.dds`,
    }));
    const { spotLights, spotCones, everyLights } = await pickPointLights({
      reader: { lights: async () => ({ lights, skipped: [] }), profile: async (path) => [path] },
      picks: { archon: pick({ sets: [pick().sets[0]] }) },
      types: [['archon', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: {} },
    });
    const { past, lights: every } = everyLights.archon.blue;
    expect([spotLights.archon.blue.length / 12, spotCones.archon.blue.of.length]).toEqual([64, 64]);
    expect([past, every.spotLights.length / 12]).toEqual([true, lights.length]);
    expect(every.spotCones.profiles).toEqual([['0.dds'], ['1.dds']]);
    expect(every.spotCones.of).toEqual(lights.map((_, x) => x % 2));
    expect(every.lightInners.spots).toHaveLength(lights.length);
  });

  it("adds a hull's smart light lamps to its spotlight lights", async () => {
    const lamp = { at: [10, 0, 0], radius: 5, light: [9, 9, 9], aim: [0, 1, 0], spread: [0, 0] };
    const { spotLights } = await pickPointLights({
      reader,
      picks: { hulk: pick({ sets: [] }) },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Hull: [1, 1, 1] } },
      lamps: { hulk: { blue: [lamp] } },
    });
    expect(spotLights.hulk.blue).toEqual([1, 0, 0, 0.5, 9, 9, 9, 0, 1, 0, 0, 0]);
  });

  it('names a hull whose lights are too faint to show', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: { hulk: pick() },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Reactor: [0, 0, POINT_LIGHT_FLOOR / 2] } },
    });
    expect(pointLights).toEqual({});
    expect(problems).toEqual([
      `point lights left out on 1 hulls (hulk): too faint to show, under a level of ${POINT_LIGHT_FLOOR}`,
    ]);
  });

  it('reports a set or a file it could not read and lights the rest', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: {
        hulk: pick({
          sets: [
            { visibilityGroup: 'primary', items: [{ redFilePath: 'broken.red' }] },
            { visibilityGroup: 'primary', unreadable: true, items: [] },
            { visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] },
          ],
        }),
      },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Reactor: [0, 0, 3] } },
    });
    expect(pointLights.hulk.blue).toHaveLength(7);
    expect(problems.toSorted()).toEqual([
      'point lights left out on 1 hulls (hulk): a child set could not be read',
      'point lights left out on 1 hulls (hulk): not a .black file',
    ]);
  });
});

describe('unflownProblems', () => {
  const flown = new Set(['hulk', 'nyx']);

  it('says nothing when every hull named is one a ship flies, built now or not', () => {
    expect(unflownProblems('point lights', ['nyx'], flown)).toEqual([]);
    expect(unflownProblems('point lights', [], flown)).toEqual([]);
  });

  it('names a hull no ship flies, so a mistyped name is not silently lit', () => {
    expect(unflownProblems('glow decals', ['nyx', 'nix', 'hulc'], flown)).toEqual([
      'glow decals are switched off for nix, hulc, which no ship flies: check the name',
    ]);
  });
});

describe('rides', () => {
  it('is only what sits on a bone that leaves its bind pose', () => {
    const states = ['still', 'moving', 'posed'];
    expect([0, 1, 2].map((bone) => rides(bone, states))).toEqual([false, true, true]);
  });

  it('is nothing past the mesh list, which the engine leaves where it is', () => {
    expect([3, 7].map((bone) => rides(bone, ['still', 'moving', 'posed']))).toEqual([false, false]);
  });

  it('is nothing on a hull no bone of which ever moves, or without a bone', () => {
    expect(rides(3, [])).toBe(false);
    expect(rides(0xffffffff, ['moving'])).toBe(false);
    expect(rides(0x80000000, ['moving'])).toBe(false);
    expect(rides(0x80000000, undefined)).toBe(false);
    expect(rides(undefined, ['moving'])).toBe(false);
  });

  it('is anything on a bone of a hull whose bones are not known', () => {
    expect(rides(0, undefined)).toBe(true);
  });
});

describe('rideOf', () => {
  const attached = (boneIndex) => ({
    transformModifiers: [{ class: 'EveChildModifierAttachToBone', boneIndex }],
  });
  const STILL_FRAME = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

  it('keeps the part a node rides, or the one its parent rode', () => {
    expect(rideOf({}, ['moving'], [4], 0, STILL_FRAME)).toEqual({ part: 0 });
    expect(rideOf({}, ['moving'], [4], 2, STILL_FRAME)).toEqual({ part: 2 });
    expect(rideOf(attached(0), ['still', 'moving'], [0, 4], 0, STILL_FRAME)).toEqual({ part: 0 });
    expect(rideOf(attached(1), ['still', 'moving'], [0, 4], 0, STILL_FRAME)).toEqual({ part: 4 });
    expect(rideOf(attached(1), ['still', 'moving'], [0, 4], 4, STILL_FRAME)).toEqual({ part: 4 });
  });

  it('refuses a moving bone with no move of its own, two parts, or a node off the ship frame', () => {
    const lost = { part: null, why: 'what sits on a moving part' };
    expect(rideOf(attached(1), ['still', 'moving'], [0, 0], 0, STILL_FRAME)).toEqual(lost);
    expect(rideOf(attached(1), ['still', 'moving'], undefined, 0, STILL_FRAME)).toEqual(lost);
    expect(rideOf(attached(1), ['still', 'moving'], [0, 4], 3, STILL_FRAME)).toEqual(lost);
    const moved = STILL_FRAME.with(12, 5);
    expect(rideOf(attached(1), ['still', 'moving'], [0, 4], 0, moved)).toEqual({
      part: null,
      why: "what sits on a moving part, placed off the ship's frame",
    });
  });

  it('rides the derived part of a node off the ship frame, for its part and frame', () => {
    const moved = STILL_FRAME.with(12, 5);
    const asked = [];
    const parts = [0, 4];
    parts.derive = (part, frame) => {
      asked.push([part, frame]);
      return 7;
    };
    expect(rideOf(attached(1), ['still', 'moving'], parts, 0, moved)).toEqual({ part: 7 });
    expect(asked).toEqual([[4, moved]]);
  });

  it('leaves a node off the ship frame out when no derived part is made for it', () => {
    const moved = STILL_FRAME.with(12, 5);
    const parts = [0, 4];
    parts.derive = () => 0;
    expect(rideOf(attached(1), ['still', 'moving'], parts, 0, moved).part).toBeNull();
    parts.derive = () => 7;
    expect(rideOf(attached(1), ['still', 'moving'], parts, 4, moved).part).toBeNull();
  });

  it('asks for no derived part on the ship frame, or for a node that rides nothing', () => {
    const parts = [0, 4];
    parts.derive = () => {
      throw new Error('asked');
    };
    expect(rideOf(attached(1), ['still', 'moving'], parts, 0, STILL_FRAME)).toEqual({ part: 4 });
    expect(rideOf({}, ['still', 'moving'], parts, 0, STILL_FRAME.with(12, 5))).toEqual({
      part: 0,
    });
  });
});

describe('profileSamples', () => {
  const dds = (halves, fourcc = 111) => {
    const bytes = Buffer.alloc(128 + halves.length * 2);
    bytes.write('DDS ', 0, 'latin1');
    bytes.writeUInt32LE(halves.length, 16);
    bytes.writeUInt32LE(fourcc, 84);
    halves.forEach((half, i) => bytes.writeUInt16LE(half, 128 + i * 2));
    return bytes;
  };
  const ONE = 0x3c00;
  const HALF = 0x3800;

  it('reads a row of half floats at evenly spaced points from the axis to behind the lamp', () => {
    const row = Array.from({ length: 63 }, (_, i) => (i < 31 ? ONE : i === 31 ? HALF : 0));
    const samples = profileSamples(dds(row));
    expect(samples).toHaveLength(PROFILE_SAMPLES);
    expect([samples[0], samples[15], samples[16], samples[31]]).toEqual([1, 1, 0, 0]);
  });

  it('holds a negative texel at zero', () => {
    expect(profileSamples(dds([0xbc00, ONE]))[0]).toBe(0);
  });

  it('refuses a profile that is not a row of 16-bit floats', () => {
    expect(() => profileSamples(dds([ONE, ONE], 113))).toThrow('a light profile that is not');
    expect(() => profileSamples(Buffer.from('nope'))).toThrow('a light profile that is not');
  });
});

describe('spriteLights', () => {
  const colors = factionColorSet({ Hull: [1, 0.5, 0], Primary: [0, 0, 2] });
  const item = (over = {}, light = {}) => ({
    position: [10, 20, 30],
    colorType: 12,
    minScale: [3],
    maxScale: [40],
    light: { translation: [0, 4, 0], outerScaleMultiplier: 2, intensity: 4, ...light },
    ...over,
  });

  it("casts each lit sprite's light from its place, as wide as its rest scale and coloured as CCP colours it", () => {
    const { lights, skipped } = spriteLights(
      [{ items: [item({ intensity: [0.5] }), item({ light: undefined })] }],
      colors,
      ['primary']
    );
    expect(skipped).toEqual([]);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [10, 24, 30]);
    expect(lights[0].radius).toBe(6);
    close(lights[0].light, [0.5 * 4 * 6, 0.25 * 4 * 6, 0]);
  });

  it("thins the colour by the sprite's saturation, then the light's", () => {
    const grey = 0.299;
    const { lights } = spriteLights(
      [{ items: [item({ colorType: 12, saturation: [0.5] }, { saturation: 0, intensity: 1 })] }],
      { Hull: [1, 0, 0] },
      ['primary']
    );
    close(lights[0].light, [grey * 6, grey * 6, grey * 6]);
  });

  it('scales the glowing core with the reach, half of it by default', () => {
    const inner = (light, over = {}) =>
      spriteLights([{ items: [item(over, light)] }], colors, ['primary']).lights[0].inner;
    expect(inner({ outerScaleMultiplier: undefined })).toBe(0.5);
    expect(inner({ outerScaleMultiplier: 4, innerScaleMultiplier: 1 })).toBe(0.25);
    expect(inner({ outerScaleMultiplier: 4 }, { minScale: [9] })).toBe(0.25);
  });

  it('takes CCP defaults: outer scale 2, rest scale 1, brightness 1, colour type 0', () => {
    const { lights } = spriteLights([{ items: [{ light: {} }] }], colors, ['primary']);
    expect(lights[0].radius).toBe(2);
    close(lights[0].light, [0, 0, 4]);
  });

  it('names the lights it leaves out and keeps to the shown groups', () => {
    const { lights, skipped } = spriteLights(
      [
        { skinned: true, items: [item({ boneIndex: 3 }), item({ boneIndex: 0xffffffff })] },
        { items: [item({ colorType: 14 }), item({}, { unreadable: true })] },
        { visibilityGroup: 'police', items: [item()] },
      ],
      colors,
      ['primary']
    );
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual([
      'a sprite light it could not read',
      'a sprite light on a moving part',
    ]);
  });
});

describe('spotlightLights', () => {
  const colors = factionColorSet({ Hull: [1, 0.5, 0], PrimarySpotlight: [0, 0, 2] });
  const item = (over = {}, light = {}) => ({
    transform: [10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 40, 0, 1, 2, 3, 1],
    colorType: 12,
    coneIntensity: [0.5],
    light: { intensity: 4, outerScaleMultiplier: 2, ...light },
    ...over,
  });

  it("casts a spotlight item's light from its place along its +Z, as CCP sizes and colours it", () => {
    const { lights, skipped } = spotlightLights(
      [{ items: [item({}, { translation: [0, 0, 1] }), item({ light: undefined })] }],
      colors,
      ['primary']
    );
    expect(skipped).toEqual([]);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [1, 2, 4]);
    close(lights[0].aim, [0, 0, 1]);
    expect(lights[0].radius).toBe(80);
    close(lights[0].light, [4 * 0.5 * 80, 2 * 0.5 * 80, 0]);
    const half = Math.atan(10 / 80);
    close(lights[0].spread, [Math.cos(half), Math.cos(half / 2)]);
  });

  it('gives a spotlight a glowing core as wide as its reach by default', () => {
    const inner = (light) =>
      spotlightLights([{ items: [item({}, light)] }], colors, ['primary']).lights[0].inner;
    expect(inner({ outerScaleMultiplier: undefined })).toBe(1);
    expect(inner({ outerScaleMultiplier: 4 })).toBe(0.25);
  });

  it('turns the cone and the offset with the item, and takes its angle multipliers', () => {
    const turned = [0, 0, -20, 0, 0, 10, 0, 0, 20, 0, 0, 0, 0, 0, 0, 1];
    const { lights } = spotlightLights(
      [
        {
          items: [
            item(
              { transform: turned },
              { translation: [0, 0, 2], innerAngleMultiplier: 1, outerAngleMultiplier: 2 }
            ),
          ],
        },
      ],
      colors,
      ['primary']
    );
    close(lights[0].aim, [1, 0, 0]);
    close(lights[0].at, [2, 0, 0]);
    const half = Math.atan(20 / 40);
    close(lights[0].spread, [Math.cos(2 * half), Math.cos(half)]);
  });

  it('names the lights it leaves out and keeps to the shown groups', () => {
    const { lights, skipped } = spotlightLights(
      [
        { skinned: true, items: [item({ boneIndex: 3 }), item({ boneIndex: 0 })] },
        { items: [item({ colorType: 14 }), item({}, { unreadable: true })] },
        { visibilityGroup: 'police', items: [item()] },
      ],
      colors,
      ['primary'],
      ['still', 'still', 'still', 'turns']
    );
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual([
      'a spotlight light it could not read',
      'a spotlight light on a moving part',
    ]);
  });
});

describe('hullLights', () => {
  const colors = factionColorSet({ Primary: [1, 0.5, 0], WhiteSpotlight: [0, 0, 2] });
  const own = (items, over = {}) => hullLights([{ items, ...over }], colors, ['primary']);

  it("reads the lights a hull lists itself, as the engine's point and spot lights", () => {
    const { points, spots, skipped } = own([
      { position: [1, 2, 3], radius: 20, innerRadius: 5, brightness: 0.5, noiseAmplitude: 1 },
      { radius: 10, brightness: 1, rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], outerAngle: 60 },
    ]);
    expect(skipped).toEqual([]);
    expect(points).toMatchObject([
      { at: [1, 2, 3], radius: 20, light: [5, 2.5, 0], inner: 0.25 },
    ]);
    expect(points[0].wave).toEqual({
      offset: 0,
      terms: [[['noise', ['*', 't', 1], 2, 2, 1], 2]],
    });
    close(spots[0].aim, [1, 0, 0]);
    close(spots[0].spread, [0.5, 1]);
  });

  it('leaves out other groups, dark lights and lights that show a video', () => {
    const lamp = { radius: 20, brightness: 1 };
    expect(own([lamp], { visibilityGroup: 'capsuleerday_25' }).points).toEqual([]);
    expect(own([{ radius: 20 }]).points).toEqual([]);
    expect(own([{ ...lamp, texturePath: 'dynamic:/inspacevideos' }]).skipped).toEqual([
      'a light of its own that shows a video',
    ]);
  });
});

describe('spotLightEntry', () => {
  const spot = (level, at = [0, 0, 0]) => ({
    at,
    radius: 2,
    light: [level, 0, 0],
    aim: [0, 0, 1],
    spread: [0.9, 0.95],
  });

  it('writes each spot as place, reach, light, aim and the cosines of its cone, brightest first', () => {
    const { entry, dropped } = spotLightEntry([spot(2), spot(5, [2, 0, 0])], [0, 0, 0], 2);
    expect(dropped).toBe(0);
    expect(entry).toEqual([
      1, 0, 0, 1, 5, 0, 0, 0, 0, 1, 0.9, 0.95, 0, 0, 0, 1, 2, 0, 0, 0, 0, 1, 0.9, 0.95,
    ]);
  });

  it('keeps the brightest the hull may carry and leaves out the faint', () => {
    const many = Array.from({ length: POINT_LIGHT_CAP + 3 }, (_, i) => spot(2 + i));
    const { entry, dropped } = spotLightEntry([...many, spot(POINT_LIGHT_FLOOR / 2)], [0, 0, 0], 1);
    expect(entry).toHaveLength(POINT_LIGHT_CAP * 12);
    expect(dropped).toBe(3);
  });
});

describe('the glowing cores of the kept lights', () => {
  const lit = (x, level, inner) => ({ at: [x, 0, 0], radius: 1, light: [level, 0, 0], inner });

  it('ranks lights by what their cores leave and lists the cores in the same order', () => {
    const { entry, inners } = pointLightEntry([lit(1, 10, 1), lit(2, 4)], [0, 0, 0], 1);
    expect([entry[0], entry[7]]).toEqual([2, 1]);
    expect(inners).toEqual([0, 1]);
    expect(pointLightEntry([lit(2, 4)], [0, 0, 0], 1).inners).toBeNull();
  });

  it('does not join two lights of one place with different cores', () => {
    const { entry } = pointLightEntry([lit(1, 10, 1), lit(1, 10, 0.5)], [0, 0, 0], 1);
    expect(entry).toHaveLength(14);
  });
});

describe('plane lights', () => {
  const set = {
    average: [0.5, 1, 0],
    items: [
      {
        colorType: 0,
        intensity: [2],
        scaling: [1, 3, 2],
        position: [10, 0, 0],
        lights: [{ translation: [0, 1, 0], outerScaleMultiplier: 2 }],
      },
    ],
  };

  it('tints a light by the average of the plane it sits on, sized by the item', () => {
    const { lights } = planeLights([set], { Primary: [1, 0.5, 1, 1] }, ['primary'], [], []);
    expect(lights).toHaveLength(1);
    expect(lights[0]).toMatchObject({ at: [10, 1, 0], radius: 6 });
    expect(planeLightEntry(lights, [0, 0, 0], 2)).toMatchObject({
      entry: [5, 0.5, 0, 3, 6, 6, 0, 0],
      inners: [0.5],
      waves: [],
    });
  });

  it('leaves a hidden set dark, and one of a black faction colour, without a word', () => {
    expect(planeLights([set], {}, ['other'], [], []).lights).toEqual([]);
    const black = planeLights([set], factionColorSet({}), ['primary'], [], []);
    expect(black).toEqual({ lights: [], skipped: [] });
  });
});

describe('waves', () => {
  const pulse = ['loop', [0, 0, 2, 1, 4, 0], 't'];
  const driven = (name, signal) => [{ name, axis: null, signal, at: signalAt(signal) }];
  const light = { color: [2, 1, 0], brightness: 1, radius: 3 };
  const at = ({ offset, terms }, time) =>
    terms.reduce((sum, [signal, scale]) => sum + scale * signalAt(signal)(time), offset);

  it('tells how bright a pulsing light is against what it is held at', () => {
    const wave = waveOf(light, driven('brightness', pulse), 1, 3);
    expect(at(wave, 2)).toBeCloseTo(2);
    expect(at(wave, 4)).toBeCloseTo(0);
  });

  it('follows the noise of a light on top of its pulse', () => {
    const noisy = { ...light, noiseAmplitude: 2, noiseFrequency: 3 };
    const wave = waveOf(noisy, driven('brightness', pulse), 1, 6);
    const noise = signalAt(['noise', 't', 2, 2, 1]);
    expect(at(wave, 1.3)).toBeCloseTo((6 * 0.65 * 2 * noise(3.9)) / 6, 3);
  });

  it('gives no wave to a light that hardly moves, and says when it cannot follow one', () => {
    expect(waveOf(light, driven('brightness', ['*', pulse, 0.01]), 1, 6)).toBeNull();
    const both = [...driven('brightness', pulse), ...driven('radius', ['+', ['sin', 't'], 2])];
    expect(waveOf({ ...light, scaleBrightness: false }, both, 1, 6)).not.toBeNull();
    const odd = [...both, ...driven('noiseAmplitude', ['noise', 't', 1, 1, 1])];
    expect(waveOf(light, odd, 1, 6)).toEqual({ unread: true });
  });

  it('adds up the waves of lights at one place by how bright each is', () => {
    const one = { light: [3, 0, 0], wave: { offset: 0, terms: [[pulse, 1]] } };
    const { wave } = joinedWave(one, { light: [1, 0, 0] });
    expect(wave).toEqual({ offset: 0.25, terms: [[pulse, 0.75]] });
    expect(joinedWave({ light: [1] }, { light: [1] })).toEqual({});
  });

  it('writes each signal once for every look that uses it', () => {
    const looks = { a: { x: { points: [[3, 0.5, [[pulse, 0.123456]]]] } }, b: { y: { spots: [[0, 1, [[pulse, 1]]]] } } };
    expect(wavesEntry(looks)).toEqual({
      signals: [pulse],
      looks: { a: { x: { points: [[3, 0.5, 0, 0.12346]] } }, b: { y: { spots: [[0, 1, 0, 1]] } } },
    });
  });
});
