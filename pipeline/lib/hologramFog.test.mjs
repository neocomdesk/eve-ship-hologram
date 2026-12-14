import { describe, expect, it } from 'vitest';
import { compose } from './hologramEffects.mjs';
import {
  FOG_FLOATS,
  MAX_FOG_PARTICLES,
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
  parameters: { AtlasInfo: [11, 11, 1, 0], Colors: [0.2, 0.6, 8, 0.01] },
  textures: { TextureMap: 'res:/smoke.dds', ColorRampMap: 'res:/ramp.dds' },
};
const row = (overrides = {}) => ({
  kind: 'fog',
  state: 'steady',
  rates: [0.5],
  frame: compose([2, 2, 2], [0, 0, 0, 1], [0, 0, 100]),
  systems: [{ maxParticleCount: 32 }],
  emitters: [steam(0.5)],
  draws: [draw],
  ...overrides,
});

describe('fogEntry', () => {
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
    expect(emitter[FOG_FLOATS - 1]).toBe(4);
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

describe('fogEntries', () => {
  it('names the converted files and keys fog by hull and faction', () => {
    const entry = fogEntry([row()], [0, 0, 0], 1);
    expect(fogTextures([entry])).toEqual(['res:/smoke.dds', 'res:/ramp.dds']);
    const files = new Map([
      ['res:/smoke.dds', 'fog-smoke.1'],
      ['res:/ramp.dds', 'fog-ramp.2'],
    ]);
    const { fog, problems } = fogEntries(
      { gc1_t1__gallente: entry, mc1_t1__minmatar: entry },
      files
    );
    expect(problems).toEqual([]);
    expect(fog.gc1_t1.gallente.draws[0].maps).toEqual(['fog-smoke.1', 'fog-ramp.2']);
    const missing = fogEntries({ gc1_t1__gallente: entry }, new Map());
    expect(missing.fog).toEqual({});
    expect(missing.problems).toHaveLength(1);
  });
});
