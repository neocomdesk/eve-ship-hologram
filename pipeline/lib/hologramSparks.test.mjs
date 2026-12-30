import { describe, expect, it } from 'vitest';
import { leanRows, sparksOf, sparkTextures, writtenSparks } from './hologramSparks.mjs';

const SPRITE = 'res:/graphics/effect/managed/space/specialfx/particles/dynamic/1layerdynv2.fx';
const key = (time, value) => ({ time, value, interpolation: 1 });
const curveOf = (...keys) => ({ class: 'Tr2CurveScalar', keys });
const rateSet = (emitter, curve, name = 'play_start') => ({
  class: 'TriCurveSet',
  name,
  curves: [curve],
  bindings: [{ sourceObject: curve, destinationObject: emitter, destinationAttribute: 'rate' }],
});
const random = (customName, minRange, maxRange) => ({
  class: 'Tr2RandomUniformAttributeGenerator',
  ...(typeof customName === 'number' ? { elementType: customName } : { customName }),
  minRange,
  maxRange,
});
const element = (usageIndex, customName) => ({
  class: 'Tr2ParticleElementDeclaration',
  usageIndex,
  customName,
});

function launcher({ keys = [key(0, 50), key(0.5, 0)], shader = SPRITE, areas = 1, force = 'Tr2ParticleFluidDragForce' } = {}) {
  const particleSystem = {
    maxParticleCount: 10,
    elements: [element(0, 'size')],
    forces: [{ class: force, drag: 0.1 }],
  };
  const emitter = {
    class: 'Tr2DynamicEmitter',
    particleSystem,
    generators: [
      { class: 'Tr2SphereShapeAttributeGenerator', position: [0, 3, 0], minPhi: 0, maxPhi: 45, maxSpeed: 20 },
      random(0, [0, 0.5, 0, 0], [0, 1, 0, 0]),
      random('size', [1, 2, 0, 0], [3, 4, 0, 0]),
    ],
  };
  const area = {
    effect: {
      effectFilePath: shader,
      resources: [{ name: 'TexMapLayer1', resourcePath: 'res:/Texture/Puff.dds' }],
      constParameters: [{ name: 'UseWorldScale', value: [1, 0, 0, 0] }],
    },
  };
  return {
    stretch: [
      {
        class: 'EveStretch',
        curveSets: [rateSet(emitter, curveOf(...keys))],
        sourceObject: {
          class: 'EveTransform',
          scaling: [2, 2, 2],
          children: [
            {
              class: 'EveTransform',
              particleEmitters: [emitter],
              particleSystems: [particleSystem],
              mesh: { transparentAreas: Array.from({ length: areas }, () => area) },
            },
          ],
        },
      },
    ],
  };
}

function gun(change = {}, keys = [key(0, 0), key(1, 2)]) {
  const sourceEmitter = {
    class: 'Tr2GpuSharedEmitter',
    maxLifeTime: 2,
    sizes: [1, 2, 3],
    color1: [1, 1, 1, 1],
    direction: [0, 0, 1],
    inheritVelocity: 0.5,
    ...change,
  };
  return { stretch: [{ class: 'EveStretch2', sourceEmitter, loop: rateSet(sourceEmitter, curveOf(...keys)) }] };
}

describe('sparksOf', () => {
  it("reads a launcher's flash at its muzzle, turned from the art's own axis and scaled", () => {
    const { sparks, skipped } = sparksOf(launcher());
    expect(skipped).toEqual([]);
    expect(sparks).toHaveLength(1);
    expect(sparks[0]).toMatchObject({
      kind: 'sprite',
      place: [0, 0],
      rate: 50,
      rates: [[0, 50], [0.5, 0]],
      most: 10,
      slots: 10,
      size: [2, 6, 4, 8],
      drag: 0.1,
      fluid: true,
      maps: ['res:/texture/puff.dds#alpha'],
    });
    const [x, y, z] = [3, 4, 5].map((i) => sparks[0].basis[i]);
    expect(Math.hypot(x, y)).toBeCloseTo(0);
    expect(Math.abs(z)).toBeCloseTo(2);
  });

  it('draws a system once for each of its areas', () => {
    expect(sparksOf(launcher({ areas: 2 })).sparks).toHaveLength(2);
  });

  it('leaves out one that never emits, and says why for one it cannot draw', () => {
    expect(sparksOf(launcher({ keys: [key(0, 0), key(1, 0)] }))).toEqual({ sparks: [], skipped: [] });
    expect(sparksOf(launcher({ shader: 'a/b/odd.fx' })).skipped).toEqual(['a particle system drawn with odd.fx']);
    expect(sparksOf(launcher({ force: 'Tr2ParticleVortexForce' })).skipped).toHaveLength(1);
  });

  it("reads the smoke of a gun's own emitter, with room for all that live at once", () => {
    const { sparks } = sparksOf(gun());
    expect(sparks[0]).toMatchObject({
      kind: 'gpu',
      place: [0, 0],
      rates: [[0, 0], [1, 2]],
      slots: 4,
      inherit: 0.5,
      direction: [0, 0, 1],
    });
    expect(sparks[0].tints).toBeUndefined();
  });

  it('keeps the colours of one whose colours change as it fires', () => {
    const effect = gun();
    const [stretch] = effect.stretch;
    const curve = { class: 'Tr2CurveColor', ...Object.fromEntries('rgba'.split('').map((c) => [c, curveOf(key(0, 0), key(1, 1))])) };
    stretch.loop.bindings.push({ sourceObject: curve, destinationObject: stretch.sourceEmitter, destinationAttribute: 'color1' });
    const [{ tints }] = sparksOf(effect).sparks;
    expect(tints).toHaveLength(2);
    expect(tints[0]).toHaveLength(17);
    expect(tints[1].slice(5, 9)).toEqual([1, 1, 1, 1]);
  });
});

describe('leanRows', () => {
  it('keeps the bends of a line and one row of a level one', () => {
    expect(leanRows([[0, 0], [1, 1], [2, 2], [3, 0]], 0.01)).toEqual([[0, 0], [2, 2], [3, 0]]);
    expect(leanRows([[0, 5], [1, 5], [2, 5]], 0.01)).toEqual([[0, 5]]);
  });
});

describe('writtenSparks', () => {
  it('names the converted textures and drops a spark with one missing', () => {
    const sparks = [{ maps: ['a'] }, { maps: ['a', 'b'] }];
    expect(sparkTextures(sparks)).toEqual(['a', 'b']);
    expect(writtenSparks(sparks, new Map([['a', 'file']]))).toEqual([{ maps: ['file'] }]);
  });
});

describe('the times a spark is sampled at', () => {
  it('stay in order where two keys lie close together', () => {
    const keys = [key(0, 0), key(0.2486, 0), key(0.2492, 1), key(0.4, 0)];
    const [{ rates }] = sparksOf(gun({}, keys)).sparks;
    const times = rates.map(([time]) => time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});
