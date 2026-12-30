import { riderEntry } from './hologramRiders.mjs';
import { describe, expect, it } from 'vitest';
import { EFFECT_VERTEX_CAP, FLARE, SHADERS } from './hologramEffects.mjs';
import {
  pickSmartLights,
  restSmartLights,
  SMART_BEAM_CAP,
  SMART_FLARE_CAP,
  SMART_FLARE_MORE,
  smartLightEntries,
  smartLightEntry,
  smartLightMeshes,
} from './hologramSmartLights.mjs';
import { factionColorSet } from './hologramSkins.mjs';

const COLORS = factionColorSet({
  PrimaryLight: [1, 0.5, 0.25],
  PrimarySpotlight: [0.2, 0.4, 0.8],
});
const PRIMARY_LIGHT = 18;
const PRIMARY_SPOTLIGHT = 36;
const FORWARD = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
const close = (values, expected) =>
  values.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4));
const quad = (over = {}) => ({
  class: 'EveSmartLightQuad',
  effect: { class: 'Tr2Effect', effectFilePath: FLARE },
  brightness: 0.5,
  staticQuadScale: [10, 4, 10],
  ...over,
});
const color = (over = {}) => ({ class: 'EveSmartLightAttributeModifierColor', ...over });
const listener = (variableName, attributeModifiers, over = {}) => ({
  class: 'EveSmartLightAttributeModifierControllerVariableListener',
  variableName,
  attributeModifiers,
  ...over,
});
const camera = (attributeModifiers, over = {}) => ({
  class: 'EveSmartLightAttributeModifierCameraDependency',
  useCameraPlacement: true,
  inversePlacementFormula: true,
  attributeModifiers,
  ...over,
});
const beam = (over = {}) => ({
  class: 'EveSmartLightMesh',
  rotationConstraint: 2,
  shaderParamColorName: 'DiffuseColor',
  staticOffsetScale: [10, 30, 10],
  mesh: {
    class: 'Tr2InstancedMesh',
    geometryResPath: 'res:/plane.gr2',
    additiveAreas: [
      {
        class: 'Tr2MeshArea',
        effect: {
          class: 'Tr2Effect',
          effectFilePath: `${SHADERS}ubershaderinstanced.fx`,
          options: [
            ['DIFFUSE_MAP_COUNT', 'ONE'],
            ['UBER_DEPTH', 'UBER_DEPTH_ON'],
          ],
          constParameters: [{ name: 'FresnelFactors', value: [1, -0.35, -1, 0] }],
          resources: [
            { name: 'DiffuseMap1', resourcePath: 'res:/white.dds' },
            { name: 'MaskMap', resourcePath: 'res:/spot.dds' },
          ],
        },
      },
    ],
  },
  ...over,
});
const lightSet = (lightGroups, over = {}) => ({
  class: 'EveChildSmartLightSet',
  distribution: {
    class: 'EveBaseDistributionMethod',
    placementGenerators: [
      { class: 'EveDistributionPlacementGeneratorParentLocators', locatorSetName: 'spots' },
    ],
    spawnTriggers: [{ class: 'EveDistributionSpawnerBurst' }],
  },
  lightGroups,
  ...over,
});
const file = (...objects) => ({ class: 'EveChildContainer', objects });
const SPOTS = [
  {
    name: 'spots',
    locators: [{ position: [1, 2, 3], rotation: FORWARD, scaling: [0.5, 0.5, 0.5] }],
  },
];
const rest = (groups, locatorSets = SPOTS, over = {}) =>
  restSmartLights(file(lightSet(groups, over)), {}, locatorSets, COLORS);

describe('restSmartLights', () => {
  it('puts a flare on each locator of the set the file names, sized by the locator', () => {
    const { flares, skipped } = rest([
      quad({
        useFactionColor: true,
        factionColor: PRIMARY_LIGHT,
        staticOffsetTranslation: [0, 2, 0],
      }),
    ]);
    expect(skipped).toEqual([]);
    expect(flares).toHaveLength(1);
    close(flares[0].at, [1, 2, 5]);
    close(flares[0].size, [5, 2]);
    close(flares[0].light, [0.5, 0.25, 0.125]);
    close(flares[0].aim, [0, 0, 1]);
    expect(flares[0].fade).toBeNull();
  });

  it('draws nothing for a set whose locators the hull lacks', () => {
    expect(rest([quad()], [{ name: 'other', locators: SPOTS[0].locators }]).flares).toEqual([]);
  });

  it('takes its own colour when it has no faction colour, and the shared one inside a group', () => {
    const own = rest([quad({ customColor: [0.2, 0.4, 0.6, 1] })]);
    close(own.flares[0].light, [0.1, 0.2, 0.3]);
    const shared = rest([
      {
        class: 'EveSmartLightColorShareGroup',
        useFactionColor: true,
        factionColor: PRIMARY_SPOTLIGHT,
        lightGroups: [quad({ customColor: [1, 0, 0, 1] })],
      },
    ]);
    close(shared.flares[0].light, [0.1, 0.2, 0.4]);
  });

  it('falls back to its own colour for a faction colour past the ones a faction has', () => {
    const { flares } = rest([
      quad({ useFactionColor: true, factionColor: 44, customColor: [0, 1, 0, 1] }),
    ]);
    close(flares[0].light, [0, 0.5, 0]);
  });

  it('draws nothing, and says nothing, for a faction colour left at black', () => {
    const { flares, skipped } = rest([quad({ useFactionColor: true, factionColor: 19 })]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([]);
  });

  it('keeps a light that only goes dark when the ship docks or warps', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener('isDocked', [color({ brightnessMultiplier: 0, blendValue: 0 })]),
          listener('IsWarping', [color({ blendColor: [1, 0, 0, 1] })]),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
  });

  it('takes the warp tint and drops what warp turns off when asked for the ship in warp', () => {
    const groups = [
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener('IsWarping', [color({ blendColor: [1, 0, 0, 1], active: false })]),
        ],
      }),
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener('IsWarping', [color({ brightnessMultiplier: 0, blendValue: 0 })]),
        ],
      }),
    ];
    const warped = restSmartLights(file(lightSet(groups)), {}, SPOTS, COLORS, null, null, true);
    expect(warped.flares).toHaveLength(1);
    close(warped.flares[0].light, [0.5, 0, 0]);
    expect(rest(groups).flares).toHaveLength(2);
  });

  it('refuses a light that follows a variable the ship at rest does not set', () => {
    const { flares, skipped } = rest([
      quad({ attributeModifiers: [listener('isSieged', [color({ brightnessMultiplier: 0 })])] }),
      quad({ attributeModifiers: [listener(undefined, [color()])] }),
      quad({ attributeModifiers: [listener('toString', [color()])] }),
    ]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([
      'a light that follows isSieged',
      'a light that follows nothing',
      'a light that follows toString',
    ]);
  });

  it('takes the value a ship in space sends, whatever the listener starts at', () => {
    const dims = [color({ brightnessMultiplier: 0, blendValue: 0 })];
    const { flares } = rest([
      quad({ attributeModifiers: [listener('IsWarping', dims, { value: 1, defaultValue: 1 })] }),
      quad({
        attributeModifiers: [
          listener('IsWarping', dims, { defaultValue: 1, invertReceivedValue: true }),
        ],
      }),
      quad({ attributeModifiers: [listener('IsWarping', dims, { invertReceivedValue: true })] }),
    ]);
    expect(flares).toHaveLength(1);
  });

  it('aims a flare along the +Y of its locator, however the locator is turned', () => {
    const half = Math.SQRT1_2;
    const turned = (rotation) =>
      rest([quad()], [{ name: 'spots', locators: [{ position: [0, 0, 0], rotation }] }]).flares[0]
        .aim;
    close(turned([0, 0, 0, 1]), [0, 1, 0]);
    close(turned([0, 0, half, half]), [-1, 0, 0]);
    close(turned([half, 0, 0, half]), [0, 0, 1]);
    close(turned([-half, 0, 0, half]), [0, 0, -1]);
  });

  it('keeps the fade of a flare within what the shader can show', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          camera([color({ brightnessMultiplier: 0, blendValue: 3 })], { attributeMultiplier: 4 }),
        ],
      }),
    ]);
    expect(flares[0].fade.reach).toBe(1);
    expect(flares[0].fade.blend).toBe(1);
  });

  it('drops a light that is dark until the ship docks', () => {
    const docking = listener('isDocked', [color({ brightnessMultiplier: 0, blendValue: 0 })], {
      invertReceivedValue: true,
    });
    const { flares, beams, lamps, skipped } = rest([
      quad({ attributeModifiers: [docking] }),
      {
        class: 'EveSmartLightColorShareGroup',
        attributeModifiers: [docking],
        lightGroups: [quad(), beam(), { class: 'EveSmartLightSpotLight' }],
      },
    ]);
    expect({ flares, beams, lamps, skipped }).toEqual({
      flares: [],
      beams: [],
      lamps: [],
      skipped: [],
    });
  });

  it('holds a colour that follows the speed at its standing value', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener(
            'IsWarping',
            [
              {
                class: 'EveSmartLightAttributeModifierExpressionBucket',
                expression: 'min(1.0, (shipSpeed*0.5)/max(shipMaxSpeed, 1.0))',
                attributeModifiers: [color({ blendColor: [1, 0, 0, 1] })],
              },
            ],
            { invertReceivedValue: true }
          ),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
  });

  it('applies a colour change that is on at rest', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          color({ blendColor: [1, 0, 0, 1], blendValue: 0.5, brightnessMultiplier: 0.5 }),
        ],
      }),
    ]);
    close(flares[0].light, [0.25, 0.125, 0.125]);
  });

  it('hands a flare that dims off its axis to the shader, with the colour it turns to', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          camera([
            color({ brightnessMultiplier: 0, useFactionColor: true, factionColor: PRIMARY_LIGHT }),
            { class: 'EveSmartLightAttributeModifierNoise' },
          ]),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
    expect(flares[0].fade.facing).toBe(true);
    expect(flares[0].fade.reach).toBe(1);
    expect(flares[0].fade.blend).toBe(1);
    close(flares[0].fade.toward, [0.5, 0.25, 0.125]);
  });

  it('refuses a view change it cannot draw', () => {
    const { flares, skipped } = rest([
      quad({ attributeModifiers: [camera([color({ brightnessMultiplier: 0.5 })])] }),
      quad({
        attributeModifiers: [
          camera([color({ brightnessMultiplier: 0 })], { useCameraDistance: true }),
        ],
      }),
    ]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual(['a light that changes with the view in a way that is not drawn']);
  });

  it('lays a beam along the locator, scaled by it, in the shared colour', () => {
    const { beams, skipped } = rest([
      {
        class: 'EveSmartLightColorShareGroup',
        useFactionColor: true,
        factionColor: PRIMARY_SPOTLIGHT,
        lightGroups: [beam({ staticOffsetTranslation: [0, -1, 0] })],
      },
    ]);
    expect(skipped).toEqual([]);
    expect(beams).toHaveLength(1);
    expect(beams[0].mesh).toBe('res:/plane.gr2');
    expect(beams[0].maps).toEqual(['res:/white.dds', 'res:/spot.dds']);
    expect(beams[0].facing).toBe(true);
    close(beams[0].color, [0.2, 0.4, 0.8]);
    close(beams[0].fresnel, [1, -0.35, -1]);
    close(beams[0].frame.slice(0, 3), [5, 0, 0]);
    close(beams[0].frame.slice(4, 7), [0, 0, 15]);
    close(beams[0].frame.slice(12, 15), [1, 2, 2]);
  });

  it('refuses a beam that does not turn to the eye or is drawn by another shader', () => {
    const other = beam();
    other.mesh = {
      ...other.mesh,
      additiveAreas: [{ effect: { effectFilePath: 'res:/other.fx' } }],
    };
    const { beams, skipped } = rest([beam({ rotationConstraint: 0 }), other]);
    expect(beams).toEqual([]);
    expect(skipped).toEqual([
      'a light beam that does not turn to the eye',
      'a light beam drawn by a shader that is not read',
    ]);
  });

  it('casts a lamp from its offset on each locator, along the locator +Y, as wide as the locator', () => {
    const lamp = {
      customColor: [1, 0.5, 0, 1],
      brightness: 2,
      radius: 40,
      staticOffsetTranslation: [0, 2, 0],
    };
    const { lamps } = rest([
      { class: 'EveSmartLightPointLight', ...lamp, innerRadius: 10 },
      { class: 'EveSmartLightSpotLight', ...lamp, outerAngle: 60, innerAngle: 30 },
      { class: 'EveSmartLightPointLight', ...lamp, radius: 0 },
    ]);
    expect(lamps).toHaveLength(2);
    for (const cast of lamps) {
      close(cast.at, [1, 2, 5]);
      close(cast.aim, [0, 0, 1]);
      expect(cast.radius).toBeCloseTo(20);
      close(cast.light, [40, 20, 0]);
    }
    expect(lamps[0].inner).toBeCloseTo(0.25);
    expect(lamps[1].inner).toBeUndefined();
    expect(lamps[0].spread).toEqual([0, 0]);
    close(lamps[1].spread, [0.5, Math.cos(Math.PI / 6)]);
  });

  it("turns a lamp by the locator's rotation first, then by its own", () => {
    const half = Math.SQRT1_2;
    const { lamps } = rest(
      [
        {
          class: 'EveSmartLightSpotLight',
          radius: 1,
          outerAngle: 10,
          staticOffsetRotation: [half, 0, 0, half],
        },
      ],
      [{ name: 'spots', locators: [{ position: [0, 0, 0], rotation: [0, 0, half, half] }] }]
    );
    close(lamps[0].aim, [-1, 0, 0]);
  });

  it('reads the locators a set carries itself, placed by the file', () => {
    const own = lightSet([quad()], {
      distribution: {
        class: 'EveBaseDistributionMethod',
        placementGenerators: [
          {
            class: 'EveDistributionPlacementGeneratorLocators',
            locators: [
              {
                position: [1, 0, 0],
                rotation: [0, 0, 0, 1],
                scaling: [1, 1, 1],
                boneIndex: 0xffffffff,
              },
            ],
          },
        ],
      },
    });
    const { flares } = restSmartLights(file(own), { translation: [0, 10, 0] }, [], COLORS);
    close(flares[0].at, [1, 10, 0]);
  });

  it('leaves out the lights on a bone, and says so', () => {
    const { flares, skipped } = rest(
      [quad()],
      [{ name: 'spots', locators: [...SPOTS[0].locators, { position: [0, 0, 0], boneIndex: 3 }] }]
    );
    expect(flares).toHaveLength(1);
    expect(skipped).toEqual(['the lights on a moving part']);
  });

  it('tags the lights on a moving part with the part they ride, when it moves', () => {
    const spots = [
      {
        name: 'spots',
        locators: [...SPOTS[0].locators, { position: [0, 0, 0], boneIndex: 3 }],
      },
    ];
    const lamp = { class: 'EveSmartLightPointLight', radius: 4 };
    const { flares, lamps, skipped } = restSmartLights(
      file(lightSet([quad(), lamp])),
      {},
      spots,
      COLORS,
      ['still', 'still', 'still', 'moving'],
      [0, 0, 0, 7]
    );
    expect(flares.map((flare) => flare.part)).toEqual([undefined, 7]);
    expect(lamps.map((cast) => cast.part)).toEqual([undefined, 7]);
    expect(skipped).toEqual([]);
  });

  it('leaves out the lights on a moving part of a set placed off the ship', () => {
    const spots = [{ name: 'spots', locators: [{ position: [0, 0, 0], boneIndex: 3 }] }];
    const { flares, skipped } = restSmartLights(
      file(lightSet([quad()])),
      { translation: [0, 1, 0] },
      spots,
      COLORS,
      ['still', 'still', 'still', 'moving'],
      [0, 0, 0, 7]
    );
    expect(flares).toEqual([]);
    expect(skipped).toEqual(['the lights on a moving part']);
  });

  it('refuses a set whose lights come and go, or that a curve drives', () => {
    const steered = quad();
    const root = {
      class: 'EveChildContainer',
      curveSets: [{ class: 'TriCurveSet', bindings: [{ destinationObject: steered }] }],
      objects: [
        lightSet([steered]),
        lightSet([quad()], {
          distribution: {
            class: 'EveBaseDistributionMethod',
            placementGenerators: [],
            spawnTriggers: [{ class: 'EveDistributionSpawnerTriggerPlane' }],
          },
        }),
      ],
    };
    const { flares, skipped } = restSmartLights(root, {}, SPOTS, COLORS);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([
      'a light set driven by a curve',
      'a light set whose lights come and go',
    ]);
  });

  it('holds noise at its mean', () => {
    const noise = { class: 'EveSmartLightAttributeModifierNoise', noiseAmplitude: 1 };
    const [plain, noisy] = [[], [noise]].map(
      (attributeModifiers) =>
        restSmartLights(file(lightSet([quad({ attributeModifiers })])), {}, SPOTS, COLORS).flares[0]
    );
    close(noisy.light, plain.light.map((value) => value / 2));
  });

  it('draws a set a curve drives as it stands once its file is settled', () => {
    const lamp = { class: 'EveSmartLightPointLight', radius: 4, lightProfilePath: 'p.dds' };
    const steered = [quad(), lamp];
    const root = {
      class: 'EveChildContainer',
      curveSets: [
        {
          class: 'TriCurveSet',
          bindings: steered.map((group) => ({ destinationObject: group })),
        },
      ],
      objects: [lightSet(steered)],
    };
    const args = [root, {}, SPOTS, COLORS, undefined, undefined, false];
    const { flares, lamps, skipped } = restSmartLights(...args, true);
    expect([flares.length, lamps.length]).toEqual([1, 1]);
    expect(lamps[0].profile).toBe('p.dds');
    expect(skipped).toEqual([]);
  });

  it('refuses every set of a file with a curve set it could not read', () => {
    const root = {
      class: 'EveChildContainer',
      curveSets: [{ class: 'TriCurveSet', unread: true }],
      objects: [lightSet([quad()])],
    };
    expect(restSmartLights(root, {}, SPOTS, COLORS).skipped).toEqual([
      'a light set driven by a curve',
    ]);
  });
});

const MESHES = new Map([
  [
    'res:/plane.gr2',
    {
      vertices: [0, 1, 2, 3].map((corner) => ({
        position: [(corner & 1) - 0.5, corner >> 1, 0],
        normal: [0, 0, 1],
        uv: [corner & 1, 1 - (corner >> 1)],
      })),
      indices: [0, 1, 2, 2, 1, 3],
      groups: [[0, 2]],
    },
  ],
]);
const FILES = new Map([
  ['res:/white.dds', 'white.aa'],
  ['res:/spot.dds', 'spot.bb'],
]);

describe('smartLightEntry', () => {
  const found = rest([
    quad({ customColor: [1, 1, 1, 1] }),
    quad({
      customColor: [1, 1, 1, 1],
      attributeModifiers: [
        camera([color({ brightnessMultiplier: 0, blendColor: [1, 0, 0, 1], blendValue: 0.5 })]),
      ],
    }),
    beam({ customColor: [0.5, 0.5, 0.5, 1] }),
  ]);

  it('writes beams as effect layers and flares as rows of sixteen numbers, in the hull frame', () => {
    const { entry, lost, dropped } = smartLightEntry(found, MESHES, FILES, [1, 2, 3], 10);
    expect({ lost, dropped }).toEqual({ lost: 0, dropped: 0 });
    expect(entry.meshes).toHaveLength(1);
    expect(entry.layers).toHaveLength(1);
    expect(entry.layers[0]).toMatchObject({
      mesh: 0,
      first: 0,
      count: 6,
      facing: 1,
      maps: ['white.aa', 'spot.bb'],
    });
    expect(entry.flares).toEqual([
      [0, 0, 0, 0.5, 0.2, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0.5, 0.2, 0.5, 0.5, 0.5, 0, 0, 1, 1, 0.5, 0, 0, 0.5],
    ]);
  });

  it('writes every flare as sixteen numbers, the last eight zero when it does not fade', () => {
    const { entry } = smartLightEntry(found, MESHES, FILES, [0, 0, 0], 10);
    expect(entry.flares.map((row) => row.length)).toEqual([16, 16]);
    expect(entry.flares.every((row) => row.every(Number.isFinite))).toBe(true);
    expect(entry.flares[0].slice(8)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('keeps the first of equals when it trims', () => {
    const tied = {
      ...found,
      flares: Array.from({ length: SMART_FLARE_CAP + 2 }, (_, i) => ({
        ...found.flares[0],
        at: [i, 0, 0],
      })),
      beams: [],
    };
    const { entry } = smartLightEntry(tied, MESHES, FILES, [0, 0, 0], 1);
    expect(entry.flares.map((row) => row[0])).toEqual(
      Array.from({ length: SMART_FLARE_CAP }, (_, i) => i)
    );
  });

  it('drops its shortest beams, then all of them, to stay within the vertices a hull may carry', () => {
    const wide = new Map([...MESHES, ['res:/other.gr2', { ...MESHES.get('res:/plane.gr2') }]]);
    const long = found.beams[0];
    const short = {
      ...long,
      mesh: 'res:/other.gr2',
      frame: long.frame.map((value, i) => (i >= 4 && i < 8 ? value / 2 : value)),
    };
    const both = { ...found, beams: [short, long] };
    const all = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 8);
    expect(all.crowded).toBe(0);
    expect(all.entry.meshes).toHaveLength(2);
    const one = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 7);
    expect(one.crowded).toBe(1);
    expect(one.entry.meshes).toHaveLength(1);
    expect(one.entry.layers).toHaveLength(1);
    expect(one.entry.layers[0].frame[5]).toBe(all.entry.layers[0].frame[5]);
    const none = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 3);
    expect(none.crowded).toBe(2);
    expect(none.entry.meshes).toEqual([]);
    expect(none.entry.layers).toEqual([]);
    expect(none.entry.flares).toHaveLength(2);
  });

  it('keeps the largest when a hull has more than it may carry', () => {
    const many = {
      ...found,
      flares: Array.from({ length: SMART_FLARE_CAP + 3 }, (_, i) => ({
        ...found.flares[0],
        size: [i + 1, 1],
      })),
      beams: Array.from({ length: SMART_BEAM_CAP + 2 }, () => found.beams[0]),
    };
    const { entry, dropped } = smartLightEntry(many, MESHES, FILES, [0, 0, 0], 1);
    expect(dropped).toBe(5);
    expect(entry.flares).toHaveLength(SMART_FLARE_CAP);
    expect(entry.layers).toHaveLength(SMART_BEAM_CAP);
    expect(entry.flares[0][3]).toBe(SMART_FLARE_CAP + 3);
  });

  it('hands back what passes the caps, largest first, for the more sets', () => {
    const many = {
      ...found,
      flares: Array.from({ length: SMART_FLARE_CAP + 3 }, (_, i) => ({
        ...found.flares[0],
        size: [i + 1, 1],
      })),
      beams: Array.from({ length: SMART_BEAM_CAP + 2 }, () => found.beams[0]),
    };
    const { past } = smartLightEntry(many, MESHES, FILES, [0, 0, 0], 1);
    expect(past.flares.map((flare) => flare.size[0])).toEqual([3, 2, 1]);
    expect(past.beams).toHaveLength(2);
    const more = smartLightEntry(past, MESHES, FILES, [0, 0, 0], 1, 8, { flares: 2, beams: 1 });
    expect(more.entry.flares).toHaveLength(2);
    expect(more.entry.layers).toHaveLength(1);
    expect(more.dropped).toBe(2);
  });
});

describe('pickSmartLights', () => {
  const part = rest([
    quad({ customColor: [1, 1, 1, 1] }),
    beam(),
    { class: 'EveSmartLightSpotLight', radius: 10, outerAngle: 30 },
  ]);
  const reader = {
    smartLights: async (controllers, item) => {
      if (item.redFilePath === 'lost') throw new Error('it is not among the files');
      return item.redFilePath === 'none' ? { flares: [], beams: [], lamps: [], skipped: [] } : part;
    },
  };
  const pick = (path, visibilityGroup = 'primary') => ({
    sets: [{ visibilityGroup, items: [{ redFilePath: path }] }],
    locatorSets: [],
    centre: [0, 0, 0],
    size: 100,
  });
  const picks = {
    lit: pick('file'),
    plain: pick('none'),
    hidden: pick('file', 'event'),
    gone: pick('lost'),
  };
  const types = Object.keys(picks).map((hull) => [hull, 'navy']);

  it('gathers the lights of the sets a faction shows, per hull and faction', async () => {
    const { picked, lamps, problems } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(Object.keys(picked)).toEqual(['lit']);
    expect(picked.lit.factions.navy.flares).toHaveLength(1);
    expect(lamps.lit.navy).toHaveLength(1);
    expect(problems).toEqual([
      'smart lights not drawn on 1 hulls (gone): it is not among the files',
    ]);
    expect(smartLightMeshes(picked)).toEqual({
      meshes: ['res:/plane.gr2'],
      textures: ['res:/white.dds', 'res:/spot.dds'],
    });
    const { smartLights } = smartLightEntries(picked, MESHES, FILES);
    expect(smartLights.lit.navy.layers).toHaveLength(1);
  });

  it('reads the light profile of a lamp that rides a part, and names one it cannot read', async () => {
    const riding = (profile) => ({ ...part.lamps[0], part: 2, profile });
    const { riders, problems } = await pickSmartLights({
      reader: {
        smartLights: async () => ({ ...part, lamps: [riding('cone.dds'), riding('gone.dds')] }),
        profile: async (path) => {
          if (path === 'gone.dds') throw new Error('a light profile that is not there');
          return [0.5];
        },
      },
      picks: { lit: pick('file') },
      types: [['lit', 'navy']],
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(riders.lit.navy.lamps.map(({ profile, curve }) => [profile, curve])).toEqual([
      ['cone.dds', [0.5]],
    ]);
    expect(problems).toEqual([
      'smart lights drawn without a light profile that is not there on 1 hulls (lit)',
    ]);
  });

  it('keeps the lights of the ship in warp only where warp changes them', async () => {
    const tinted = { ...part, flares: part.flares.map((flare) => ({ ...flare, light: [1, 0, 0] })) };
    const warpReader = {
      smartLights: async (controllers, item) => ({
        ...(await reader.smartLights(controllers, item)),
        ...(item.redFilePath === 'file' ? { warp: tinted } : {}),
      }),
    };
    const { picked, inWarp } = await pickSmartLights({
      reader: warpReader,
      picks: { lit: pick('file'), plain: pick('none'), same: { ...pick('same') } },
      types: [
        ['lit', 'navy'],
        ['plain', 'navy'],
        ['same', 'navy'],
      ],
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(Object.keys(picked)).toEqual(['lit', 'same']);
    expect(Object.keys(inWarp)).toEqual(['lit']);
    expect(inWarp.lit.factions.navy.flares[0].light).toEqual([1, 0, 0]);
    expect(inWarp.lit.factions.navy.beams).toEqual(picked.lit.factions.navy.beams);
  });

  it('counts the vertices the hull already carries for its effects', async () => {
    const { picked } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    const full = smartLightEntries(picked, MESHES, FILES, { lit__navy: EFFECT_VERTEX_CAP - 3 });
    expect(full.smartLights.lit.navy.layers).toEqual([]);
    expect(full.smartLights.lit.navy.flares).toHaveLength(1);
    expect(full.problems).toEqual([
      `lit: 1 light beams are left out, past the ${EFFECT_VERTEX_CAP} vertices a hull may carry`,
    ]);
    const room = smartLightEntries(picked, MESHES, FILES, { lit__navy: EFFECT_VERTEX_CAP - 4 });
    expect(room.smartLights.lit.navy.layers).toHaveLength(1);
    expect(room.problems).toEqual([]);
  });

  it('writes the lights past the caps to the more sets, and names only what passes those too', () => {
    const flare = { at: [0, 0, 0], size: [1, 1], light: [1, 1, 1] };
    const picked = {
      big: {
        centre: [0, 0, 0],
        size: 1,
        factions: {
          navy: {
            flares: Array.from({ length: SMART_FLARE_CAP + SMART_FLARE_MORE + 2 }, () => flare),
            beams: [],
          },
        },
      },
    };
    const { smartLights, more, problems } = smartLightEntries(picked, MESHES, FILES);
    expect(smartLights.big.navy.flares).toHaveLength(SMART_FLARE_CAP);
    expect(more.big__navy.flares).toHaveLength(SMART_FLARE_MORE);
    expect(problems).toEqual(['big: 2 smart lights past the most a hull may carry']);
  });

  it('keeps a flare as wide as the game draws it, however small the hull', async () => {
    const { picked, problems } = await pickSmartLights({
      reader,
      picks: { small: { ...pick('file'), size: 5 }, large: { ...pick('file'), size: 5000 } },
      types: [
        ['small', 'navy'],
        ['large', 'navy'],
      ],
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(picked.small.factions.navy.flares).toEqual(picked.large.factions.navy.flares);
    expect(problems).toEqual([]);
  });

  it('says when a set could not be read or the faction has no colours', async () => {
    const unreadable = {
      ...pick('file'),
      sets: [{ visibilityGroup: 'primary', unreadable: true }],
    };
    const { picked, problems } = await pickSmartLights({
      reader,
      picks: { unreadable, lit: pick('file'), plain: pick('none') },
      types: [
        ['unreadable', 'navy'],
        ['lit', 'bare'],
        ['plain', 'bare'],
      ],
      factionGroups: { navy: ['primary'], bare: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(picked).toEqual({});
    expect(problems).toEqual([
      'smart lights not drawn on 1 hulls (unreadable): a child set could not be read',
      'smart lights not drawn on 1 hulls (lit): the faction bare has no colours',
    ]);
  });

  it('says when a beam lost its texture', async () => {
    const { picked } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    const { smartLights, problems } = smartLightEntries(picked, MESHES, new Map());
    expect(smartLights.lit.navy.layers).toEqual([]);
    expect(problems).toEqual(['lit: 1 light beams lack a mesh or a texture, so are not drawn']);
  });
});

describe('riderEntry', () => {
  it('lists every lamp beside the released list when there are more than it takes', () => {
    const lamps = Array.from({ length: 70 }, (_, x) => ({
      at: [x, 0, 0],
      radius: 1,
      light: [100 - x, 1, 1],
      part: 2,
    }));
    const { entry, dimmed } = riderEntry({ lamps }, MESHES, FILES, [0, 0, 0], 1);
    expect([entry.lamps.length / 13, entry.moreLamps.length / 13, dimmed]).toEqual([64, 70, 0]);
    const few = riderEntry({ lamps: lamps.slice(0, 3) }, MESHES, FILES, [0, 0, 0], 1);
    expect(few.entry).not.toHaveProperty('moreLamps');
  });

  const spots = [{ name: 'spots', locators: [{ position: [0, 0, 0], boneIndex: 1 }] }];
  const found = restSmartLights(
    file(
      lightSet([
        quad({ customColor: [1, 1, 1, 1] }),
        beam({ customColor: [0.5, 0.5, 0.5, 1] }),
        {
          class: 'EveSmartLightPointLight',
          radius: 4,
          customColor: [1, 1, 1, 1],
          brightness: 2,
        },
      ])
    ),
    {},
    spots,
    COLORS,
    ['still', 'moving'],
    [0, 3]
  );

  it('writes what rides a part as an effect set whose layers, flares and lamps name the part', () => {
    const { entry } = riderEntry(
      {
        flares: found.flares,
        layers: found.beams,
        lamps: [...found.lamps, { at: [10, 0, 0], radius: 2, light: [5, 5, 5], part: 2 }],
      },
      MESHES,
      FILES,
      [0, 0, 0],
      10
    );
    expect(entry.layers.map((layer) => layer.part)).toEqual([3]);
    expect(entry.flares.map((row) => [row.length, row.at(-1)])).toEqual([[17, 3]]);
    expect(entry.lamps).toEqual([
      ...[0, 0, 0, 0.4, 8, 8, 8, 0, 1, 0, 0, 0, 3],
      ...[1, 0, 0, 0.2, 5, 5, 5, 0, 0, 1, 0, 0, 2],
    ]);
  });

  it('pads a flare that does not fade to sixteen numbers before its part', () => {
    const plain = { at: [0, 0, 0], size: [2, 2], light: [1, 1, 1], part: 4 };
    const { entry } = riderEntry({ flares: [plain] }, MESHES, FILES, [0, 0, 0], 1);
    expect(entry.flares[0]).toHaveLength(17);
    expect(entry.flares[0].slice(8)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 4]);
  });
});
