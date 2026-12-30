import { describe, expect, it } from 'vitest';
import { compose } from './hologramEffects.mjs';
import {
  BURST_SAMPLES,
  FOG_FLOATS,
  MAX_FOG_PARTICLES,
  burstOf,
  flameEntry,
  fogEntries,
  fogEntry,
  fogTextures,
} from './hologramFog.mjs';

const uniform = (elementType, minRange, maxRange, customName) => ({
  class: 'Tr2RandomUniformAttributeGenerator',
  elementType,
  minRange,
  maxRange,
  ...(customName ? { customName } : {}),
});
const steam = (rate) => ({
  class: 'Tr2DynamicEmitter',
  rate,
  generators: [
    {
      class: 'Tr2SphereShapeAttributeGenerator',
      position: [10, 0, 0],
      rotation: [0, 0, 0, 1],
      minRadius: 0,
      maxRadius: 2,
      minPhi: 0,
      maxPhi: 90,
      minTheta: 0,
      maxTheta: 0,
      minSpeed: 4,
      maxSpeed: 8,
    },
    uniform(0, [0, 4, 0, 0], [0, 8, 0, 0]),
    uniform(4, [-45, 0, 0, 0], [45, 0, 0, 0], 'rotation'),
    uniform(4, [0.03, 0, 0, 0], [-0.03, 0, 0, 0], 'rotationVelocity'),
    uniform(4, [20, 160, 0, 0], [2, 6, 0, 0], 'sizeDynamic'),
  ],
});
const draw = {
  area: 'transparentAreas',
  shader: 'res:/graphics/effect/managed/space/specialfx/particles/motionvector.fx',
  options: { COLOR_RAMP: 'COLOR_RAMP_ENABLED' },
  parameters: { AtlasInfo: [11, 11, 1, 0], Colors: [0.2, 0.6, 8, 0.01], UseWorldScale: 1 },
  textures: {
    TextureMap: 'res:/smoke.dds',
    ColorRampMap: 'res:/ramp.dds',
    GradientMap: 'res:/smoke_flw.dds',
  },
};
const row = (overrides = {}) => ({
  kind: 'fog',
  state: 'steady',
  rates: [0.5],
  frame: compose([2, 2, 2], [0, 0, 0, 1], [0, 0, 100]),
  systems: [
    {
      maxParticleCount: 32,
      customs: [
        [0, 'sizeDynamic'],
        [1, 'rotation'],
        [2, 'rotationVelocity'],
      ],
    },
  ],
  emitters: [steam(0.5)],
  draws: [draw],
  ...overrides,
});

describe('fogEntry', () => {
  it("shares a full particle pool between the system's emitters", () => {
    const entry = (rates, maxParticleCount) =>
      fogEntry(
        [
          row({
            rates,
            emitters: rates.map(steam),
            systems: [{ ...row().systems[0], maxParticleCount }],
          }),
        ],
        [0, 0, 0],
        100
      ).draws[0].emitters;
    const full = entry([1, 3], 6);
    expect(full.map((emitter) => emitter[20])).toEqual([0.25, 0.75]);
    expect(full.map((emitter) => emitter[FOG_FLOATS - 1])).toEqual([2, 6]);
    expect(entry([1, 3], 24).map((emitter) => emitter[20])).toEqual([1, 3]);
  });

  it('places an at-rest fog emitter in the hull frame, sized by its world scale', () => {
    const { draws, skipped } = fogEntry([row()], [0, 0, 50], 10);
    expect(skipped).toEqual([]);
    expect(draws).toHaveLength(1);
    const [only] = draws;
    expect(only.maps).toEqual(['res:/smoke.dds', 'res:/ramp.dds']);
    expect(only.atlas).toEqual([11, 11]);
    expect(only.brightness).toBe(8);
    const [emitter] = only.emitters;
    expect(emitter).toHaveLength(FOG_FLOATS);
    expect(emitter.slice(0, 3)).toEqual([2, 0, 5]);
    expect(emitter.slice(3, 12)).toEqual([0.2, 0, 0, 0, 0.2, 0, 0, 0, 0.2]);
    expect(emitter.slice(12, 14)).toEqual([0, 2]);
    expect(emitter[15]).toBeCloseTo(Math.PI / 2, 4);
    expect(emitter.slice(18, 23)).toEqual([4, 8, 0.5, 4, 8]);
    expect(emitter.slice(23, 27)).toEqual([4, 0.4, 32, 1.2]);
    expect(emitter.slice(27, 31)).toEqual([-0.7854, 0.7854, 0.03, -0.03]);
    expect(emitter[FOG_FLOATS - 1]).toBe(4);
    expect(only.look).toEqual([0.2, 0.6, 0.01, 1, 0]);
    expect(only.flow).toBe('res:/smoke_flw.dds');
    expect(only).not.toHaveProperty('bursts');
  });

  it('leaves out fog that does not emit at rest, flames, and emitters it cannot read', () => {
    const gpu = { class: 'Tr2GpuUniqueEmitter', rate: 3 };
    const { draws, skipped } = fogEntry(
      [
        row({ state: 'off' }),
        row({ kind: 'flame' }),
        row({ emitters: [gpu, steam(1)], rates: [3, 1] }),
        row({ draws: [{ ...draw, area: 'additiveAreas' }] }),
      ],
      [0, 0, 0],
      1
    );
    expect(draws).toHaveLength(1);
    expect(draws[0].emitters).toHaveLength(1);
    expect(skipped).toEqual(['a Tr2GpuUniqueEmitter', 'a system drawn in additiveAreas']);
  });

  it('draws the fog of a ship in warp from the rates warp gives it', () => {
    const rows = [
      row({ state: 'off', rates: [0], warpRates: [2] }),
      row({ rates: [0.5], warpRates: [0] }),
      row({ state: 'hidden', rates: [0], warpRates: [4] }),
      row({ state: 'off', rates: [0], warpRates: [null] }),
      row({ rates: [0.5], warpRates: [3], hiddenInWarp: true }),
    ];
    const { draws } = fogEntry(rows, [0, 0, 0], 1, true);
    expect(draws).toHaveLength(1);
    expect(draws[0].emitters[0][20]).toBe(2);
    expect(fogEntry(rows, [0, 0, 0], 1).draws[0].emitters[0][20]).toBe(0.5);
  });

  it('holds a hull to its particle cap', () => {
    const rows = Array.from({ length: 70 }, () => row({ rates: [1], emitters: [steam(1)] }));
    const { draws, skipped } = fogEntry(rows, [0, 0, 0], 1);
    const slots = draws.flatMap((d) => d.emitters).reduce((sum, e) => sum + e[FOG_FLOATS - 1], 0);
    expect(slots).toBeLessThanOrEqual(MAX_FOG_PARTICLES);
    expect(skipped).toEqual([`fog past the ${MAX_FOG_PARTICLES} particles a hull may carry`]);
  });
});

const fire = {
  class: 'Tr2DynamicEmitter',
  rate: 0,
  generators: [
    { ...steam(1).generators[0] },
    uniform(0, [0, 4, 0, 0], [0, 4.5, 0, 0]),
    uniform(4, [18, 27, 0, 0], [18, 36, 0, 0], 'size'),
    uniform(4, [0, 0, 0, 0], [360, 0, 0, 0], 'spin'),
    uniform(4, [-0.3, 0, 0, 0], [0.3, 0, 0, 0], 'spinVel'),
  ],
};
const masked = {
  area: 'additiveAreas',
  shader: 'res:/graphics/effect/managed/space/specialfx/particles/dynamic/2layerdynmaskv2.fx',
  options: {},
  parameters: {
    Color1: [0, 0, 0, 0],
    Color2: [1, 1, 1, 1],
    ColorMidpoint: [0.25, 0, 0, 0],
    SpriteColor: [1.4, 2.1, 3, 1.5],
    Layer1TexCoordSpeed: [0.02, -0.04, 0, 0],
  },
  textures: {
    MaskMap: 'res:/fireshape.dds',
    TexMapLayer1: 'res:/firetile.dds',
    TexMapLayer2: 'res:/firetile.dds',
  },
};
const flame = (overrides = {}) =>
  row({
    kind: 'flame',
    rates: [4],
    emitters: [fire],
    systems: [
      {
        maxParticleCount: 24,
        customs: [
          [0, 'size'],
          [1, 'spin'],
          [2, 'spinVel'],
        ],
        forces: [],
      },
    ],
    draws: [masked],
    ...overrides,
  });

describe('flameEntry', () => {
  it("draws a masked flame from its own size elements, in world units, with the shader's defaults", () => {
    const { draws, masks, skipped } = flameEntry([flame(), row()], [0, 0, 0], 10);
    expect(skipped).toEqual([]);
    expect(draws).toEqual([]);
    expect(masks).toHaveLength(1);
    const [only] = masks;
    expect(only.maps).toEqual(['res:/firetile.dds', 'res:/firetile.dds', 'res:/fireshape.dds']);
    expect(only.colours).toHaveLength(32);
    expect(only.colours.slice(8, 12)).toEqual([0, 0, 0, 0]);
    expect(only.colours.slice(12, 16)).toEqual([1.4, 2.1, 3, 1.5]);
    expect(only.colours.slice(16, 20)).toEqual([1, 1, 0, 0]);
    expect(only.colours.slice(24, 28)).toEqual([0.02, -0.04, 0, 0]);
    expect(only.colours.slice(28)).toEqual([0.25, 0, 0, 0]);
    const [emitter] = only.emitters;
    expect(emitter.slice(23, 27)).toEqual([1.8, 1.8, 2.7, 3.6]);
    expect(emitter.slice(27, 31)).toEqual([0, 360, -0.3, 0.3]);
    expect(emitter[FOG_FLOATS - 1]).toBe(18);
  });

  it('takes a colour the effect inherits from the faction, scaled by its binding', () => {
    const inheriting = flame({
      draws: [{ ...masked, inherits: { SpriteColor: ['Reactor', 0.2], Color2: ['PrimaryFx', 0] } }],
    });
    const colors = { Reactor: [1.5, 3, 4] };
    const [mask] = flameEntry([inheriting], [0, 0, 0], 10, false, colors).masks;
    expect(mask.colours.slice(12, 16)).toEqual([0.3, 0.6, 0.8, 1.5]);
    expect(mask.colours.slice(4, 8)).toEqual([1, 1, 1, 1]);
    expect(flameEntry([inheriting], [0, 0, 0], 10).masks[0].colours.slice(12, 16)).toEqual([
      1.4, 2.1, 3, 1.5,
    ]);
  });

  it('takes a faction colour that reaches it through a colour mixer', () => {
    const mixer = { color1: 'PrimaryFx', color2: [0, 0, 0, 1], saturation: 0.9, brightness: 0.9 };
    const inheriting = flame({ draws: [{ ...masked, inherits: { SpriteColor: [mixer, 0.9] } }] });
    const colors = { PrimaryFx: [0.473, 0.727, 0.9] };
    const [mask] = flameEntry([inheriting], [0, 0, 0], 10, false, colors).masks;
    expect(mask.colours.slice(12, 16)).toEqual([0.4003, 0.5855, 0.7116, 1.5]);
    expect(flameEntry([inheriting], [0, 0, 0], 10).masks[0].colours.slice(12, 15)).toEqual([
      1.4, 2.1, 3,
    ]);
  });

  it('draws a bursting motion vector flame with its burst, drag and second ramp', () => {
    const vent = {
      ...draw,
      options: { COLOR_RAMP: 'COLOR_RAMP_2_RAMPS' },
      parameters: {
        AtlasInfo: [6, 6, 1, 0],
        Colors: [0, 1, 1, 0.035],
        Colors2: [1, 1, 1, 0.9],
        SelfIllumination: [0.31, 1.16, 6, 0],
        UseWorldScale: [1, 0, 0, 0],
      },
      textures: { ...draw.textures, SelfIlluminationGradientMap: 'res:/glow.dds' },
    };
    const values = [0, 0, 5, 10, 10, 0, 0, 0, 0];
    const { draws, masks } = flameEntry(
      [
        row({
          kind: 'flame',
          state: 'bursts',
          rates: [[-0.04, 10]],
          rateCurves: [{ period: 8, values }],
          systems: [
            { ...row().systems[0], forces: [{ class: 'Tr2ParticleDragForce', drag: 0.6 }] },
          ],
          draws: [vent],
        }),
      ],
      [0, 0, 0],
      1
    );
    expect(masks).toEqual([]);
    const [only] = draws;
    expect(only.look).toEqual([0, 1, 0.035, 0.9, 0]);
    expect(only.glow).toBe('res:/glow.dds');
    expect(only.glowLook).toEqual([0.31, 1.16, 6]);
    expect(only.drag).toBe(0.6);
    expect(only.emitters[0][20]).toBe(10);
    expect(only.bursts).toEqual([burstOf({ period: 8, values })]);
  });
});

describe('burstOf', () => {
  it('keeps the window a burst fires in, as fractions of its peak', () => {
    const burst = burstOf({ period: 8, values: [0, 0, 5, 10, 10, -1, 0, 0, 0] });
    expect(burst).toHaveLength(2 + BURST_SAMPLES);
    expect(burst.slice(0, 2)).toEqual([8, 4]);
    expect(burst[2]).toBe(0);
    expect(burst.at(-1)).toBe(0);
    expect(Math.max(...burst.slice(2))).toBe(1);
    expect(burstOf({ period: 8, values: [0, 0, 0] })).toEqual([]);
    expect(burstOf(null)).toEqual([]);
  });
});

describe('fogEntries', () => {
  it('names the converted files and keys fog by hull and faction', () => {
    const entry = fogEntry([row()], [0, 0, 0], 1);
    expect(fogTextures([entry])).toEqual(['res:/smoke.dds', 'res:/ramp.dds', 'res:/smoke_flw.dds']);
    const files = new Map([
      ['res:/smoke.dds', 'fog-smoke.1'],
      ['res:/ramp.dds', 'fog-ramp.2'],
      ['res:/smoke_flw.dds', 'fog-smoke_flw.3'],
    ]);
    const { fog, problems } = fogEntries(
      { gc1_t1__gallente: entry, mc1_t1__minmatar: entry },
      files
    );
    expect(problems).toEqual([]);
    expect(fog.gc1_t1.gallente.draws[0].maps).toEqual(['fog-smoke.1', 'fog-ramp.2']);
    expect(fog.gc1_t1.gallente.draws[0].flow).toBe('fog-smoke_flw.3');
    const missing = fogEntries({ gc1_t1__gallente: entry }, new Map());
    expect(missing.fog).toEqual({});
    expect(missing.problems).toHaveLength(1);
  });
});
