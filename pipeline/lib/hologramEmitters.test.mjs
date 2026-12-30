import { describe, expect, it } from 'vitest';
import { compose } from './hologramEffects.mjs';
import { emitterEntries, emitterEntry, MAX_EMITTER_PARTICLES } from './hologramEmitters.mjs';

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 0, 0, 1];
const gpu = {
  class: 'Tr2GpuUniqueEmitter',
  rate: 10,
  maxLifeTime: 2,
  sizes: [1, 2, 3],
  color1: [1, 1, 1, 1],
  direction: [0, 0, 2],
  position: [1, 0, 0],
};
const row = (emitter, over = {}) => ({
  state: 'steady',
  propagator: null,
  kind: 'other',
  rates: [emitter.rate],
  rateCurves: [null],
  warpRates: [0],
  emitterKinds: [emitter.class],
  emitters: [emitter],
  systems: [],
  draws: [],
  frame: identity,
  ...over,
});

describe('emitterEntry', () => {
  it('places a GPU emitter in the hull and fills what its file leaves out', () => {
    const [made] = emitterEntry([row(gpu)]).emitters;
    expect(made).toMatchObject({
      kind: 'gpu',
      at: [3, 0, 0],
      direction: [0, 0, 1],
      slots: 20,
      rate: 10,
      exponent: 0.5,
      stretch: 0,
    });
  });

  it('leaves out what a propagator fires, what emits nothing in warp and what is past the cap', () => {
    expect(emitterEntry([row(gpu, { propagator: '' })])).toEqual({
      emitters: [],
      skipped: ['a particle system an effect propagator fires on an event'],
    });
    expect(emitterEntry([row(gpu)], true).emitters).toEqual([]);
    const many = { ...gpu, rate: MAX_EMITTER_PARTICLES };
    expect(emitterEntry([row(many)]).skipped).toEqual([
      `particles past the ${MAX_EMITTER_PARTICLES} a hull may carry`,
    ]);
  });

  it('leaves out a splash its curve fires once', () => {
    const rateCurves = [{ once: true, period: 0.2, values: [0, 1, 0] }];
    expect(emitterEntry([row(gpu, { rateCurves })]).emitters).toEqual([]);
  });

  it('places by the frame at rest, and leaves out a system it scales to nothing', () => {
    const nothing = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1];
    const driven = emitterEntry([row(gpu, { frame: nothing, restFrame: identity })]);
    expect(driven.emitters).toHaveLength(1);
    expect(emitterEntry([row(gpu, { frame: nothing })])).toEqual({
      emitters: [],
      skipped: ['a particle system scaled to nothing at rest'],
    });
  });

  it('draws a one layer sprite system, pulled by its attractor and scaled as its shader asks', () => {
    const uniform = (elementType, customName, min, max) => ({
      class: 'Tr2RandomUniformAttributeGenerator',
      elementType,
      customName,
      minRange: min,
      maxRange: max,
    });
    const emitter = {
      class: 'Tr2DynamicEmitter',
      rate: 4,
      generators: [
        uniform(0, undefined, [0, 1, 0, 0], [0, 2, 0, 0]),
        uniform(4, 'size', [5, 9, 0, 0], [6, 10, 0, 0]),
        { class: 'Tr2SphereShapeAttributeGenerator' },
      ],
    };
    const sprite = row(emitter, {
      systems: [
        {
          maxParticleCount: 6,
          customs: [[0, 'size']],
          forces: [{ class: 'Tr2ParticleAttractorForce', magnitude: -3, position: [0, 0, 0] }],
        },
      ],
      draws: [
        {
          area: 'additiveAreas',
          shader: 'res:/graphics/effect/managed/space/specialfx/particles/dynamic/1layerdynv2.fx',
          textures: { TexMapLayer1: 'res:/a.dds' },
        },
      ],
    });
    const [made] = emitterEntry([sprite]).emitters;
    expect(made).toMatchObject({
      kind: 'sprite',
      slots: 6,
      size: [5, 6, 9, 10],
      attractor: [0, 0, 0, -3],
      maps: ['res:/a.dds'],
    });
    const two = row(
      { ...emitter, particleSystem: 'second' },
      {
        draws: sprite.draws,
        systems: [{ name: 'first', maxParticleCount: 2, customs: [], forces: [] }, {
          ...sprite.systems[0],
          name: 'second',
        }],
      }
    );
    expect(emitterEntry([two]).emitters).toMatchObject([{ slots: 6, size: [5, 6, 9, 10] }]);

    const scaled = (UseWorldScale, drawn = {}) => {
      const [draw] = sprite.draws;
      const parameters = { UseWorldScale: [UseWorldScale], VelocityStretch: [3] };
      return emitterEntry([
        { ...sprite, frame: compose([6, 6, 6]), draws: [{ ...draw, ...drawn, parameters }] },
      ]).emitters[0];
    };
    expect(scaled(1)).toMatchObject({ size: [30, 36, 54, 60], stretch: 0.5 });
    expect(scaled(0)).toMatchObject({ size: [5, 6, 9, 10], stretch: 3 });
    const masked = {
      shader: 'res:/graphics/effect/managed/space/specialfx/particles/dynamic/2layerdynmaskv2.fx',
      textures: { TexMapLayer1: 'res:/a.dds', TexMapLayer2: 'res:/b.dds', MaskMap: 'res:/c.dds' },
    };
    expect(scaled(1, masked)).toMatchObject({ size: [30, 36, 54, 60], stretch: 0.08333 });
    expect(scaled(0, masked)).toMatchObject({ size: [5, 6, 9, 10], stretch: 3 });
  });
});

describe('emitterEntries', () => {
  it('names the files, and drops an emitter whose texture was not converted', () => {
    const picked = {
      hull__amarr: { centre: [0, 0, 0], size: 2, emitters: [{ maps: ['a'] }, { maps: ['b'] }] },
    };
    const { emitters, problems } = emitterEntries(picked, new Map([['a', 'fog-a']]));
    expect(emitters.hull.amarr.emitters).toEqual([{ maps: ['fog-a'] }]);
    expect(problems).toHaveLength(1);
  });
});
