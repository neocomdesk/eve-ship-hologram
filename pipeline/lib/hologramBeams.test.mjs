import { describe, expect, it } from 'vitest';
import { beamDraws, brightened, gated, shipBeamDraws, thirdMaps } from './hologramBeams.mjs';
import { floatPeak } from './hologramFloatTexture.mjs';

const UBER = 'res:/graphics/effect/managed/space/specialfx/ubershadertwosided.fx';
const child = (name) => ({
  class: 'EveChildMesh',
  name,
  scaling: [2, 2, 2],
  mesh: {
    class: 'Tr2Mesh',
    geometryResPath: 'cone.gr2',
    additiveAreas: [
      {
        class: 'Tr2MeshArea',
        index: 0,
        count: 1,
        effect: {
          class: 'Tr2Effect',
          effectFilePath: UBER,
          parameters: [{ class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [0.3, 1, 0, 0] }],
          constParameters: [],
          resources: ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'].map((name) => ({
            name,
            resourcePath: `res:/${name}.dds`,
          })),
        },
      },
    ],
  },
});

function effect() {
  const [sourceObject, stretchObject] = [child('muzzle'), child('span')];
  const curve = { class: 'Tr2CurveScalar', keys: [[0, 0], [1, 1], [2, 1], [3, 0]].map(([time, value]) => ({ time, value, interpolation: 1 })) };
  const camera = { class: 'EveCameraFxAttributes' };
  const [fresnel] = stretchObject.mesh.additiveAreas[0].effect.parameters;
  return {
    stretch: [
      {
        class: 'EveStretch3',
        sourceObject,
        stretchObject,
        destObject: null,
        length: { class: 'TriFloat', value: 0 },
        curveSets: [
          {
            class: 'TriCurveSet',
            name: 'Firing_CS',
            ranges: [
              { name: 'idle_2_firing', startTime: 0, endTime: 1 },
              { name: 'firing_2_idle', startTime: 2, endTime: 3 },
            ],
            curves: [curve],
            bindings: [
              { sourceObject: curve, sourceAttribute: 'currentValue', destinationObject: fresnel, destinationAttribute: 'value.y' },
              { sourceObject: camera, sourceAttribute: 'distance', destinationObject: sourceObject, destinationAttribute: 'scaling.x' },
            ],
          },
        ],
      },
    ],
  };
}

describe('beamDraws', () => {
  it('leaves an effect of another kind alone', () => {
    expect(beamDraws({ stretch: [{ class: 'EveStretch2' }] })).toBeNull();
    expect(beamDraws({ stretch: [] })).toBeNull();
  });

  it('samples opening and closing, and puts each part at its place', () => {
    const { phases, times, layers, stretches } = beamDraws(effect());
    expect(phases).toEqual({ start: [0, 1], stop: [2, 3] });
    expect([times[0], times.at(-1)]).toEqual([0, 3]);
    expect(stretches).toBe(1);
    expect(layers.map(({ place }) => place)).toEqual([[0, 0], [0, 1]]);
    const [muzzle] = layers;
    expect(muzzle.samples).toHaveLength(times.length * 3);
    expect(muzzle.samples[times.length].frame[0]).toBeGreaterThan(muzzle.samples[0].frame[0] * 10);
  });
});

const scalar = (keys, rest = {}) => ({
  class: 'Tr2CurveScalar',
  keys: keys.map(([time, value]) => ({ time, value, interpolation: 1 })),
  ...rest,
});
const bind = (sourceObject, destinationObject, destinationAttribute, rest = {}) => ({
  sourceObject,
  sourceAttribute: 'currentValue',
  destinationObject,
  destinationAttribute,
  ...rest,
});
const parameter = (object, name) => {
  const { parameters } = object.mesh.additiveAreas[0].effect;
  let found = parameters.find((one) => one.name === name);
  if (!found) parameters.push((found = { class: 'Tr2Vector4Parameter', name, value: [0, 0, 0, 0] }));
  return found;
};
const fresnels = (draws, layer = 0) =>
  draws.layers[layer].samples.slice(0, draws.times.length - 1).map(({ fresnel }) => fresnel[1]);

describe('a gun whose firing effect ends its own shot', () => {
  const vorton = () => {
    const shot = effect();
    shot.stretch[0].controllers = [
      { class: 'Tr2Controller', actions: [{ class: 'Tr2ActionSetValue', path: 'IsFiring', value: '0' }] },
    ];
    return shot;
  };

  it('plays all of it again each cycle', () => {
    expect(beamDraws(vorton()).phases).toEqual({ start: [0, 3], repeats: true });
  });

  it('is as bright as its third map where the curves have moved it', () => {
    const shot = vorton();
    const [stretch] = shot.stretch;
    const { effect: shader } = stretch.sourceObject.mesh.additiveAreas[0];
    shader.options = [['DIFFUSE_MAP_COUNT', 'THREE']];
    shader.resources.push({ name: 'DiffuseMap3', resourcePath: 'res:/gate.dds' });
    const window = parameter(stretch.sourceObject, 'TextureTransform3');
    window.value = [0, 0, 1, 0.25];
    const slid = scalar([[0, 0], [1, 0.5], [2, 1]]);
    stretch.curveSets.push({
      class: 'TriCurveSet',
      name: 'play_start',
      curves: [slid],
      bindings: [bind(slid, window, 'value.y')],
    });
    const draws = beamDraws(shot);
    expect(thirdMaps(draws)).toEqual(['res:/gate.dds']);
    const plain = draws.layers[0].samples.map((layer) => layer?.color[0]);
    const { layers, times } = gated(draws, new Map([['res:/gate.dds', [0, 0, 0.5, 1]]]));
    const level = (time) => {
      const at = times.indexOf(time);
      return layers[0].samples[at].color[0] / plain[at];
    };
    expect([0, 1, 2].map(level)).toEqual([0, 1, 0]);
  });

  it('is gone when its time is up, whatever its curves leave on', () => {
    const shown = (shot) => {
      const { times, layers } = beamDraws(shot);
      return layers[0].samples.map((layer, i) => [times[i % times.length], layer !== null]);
    };
    expect(shown(vorton()).filter(([time]) => time === 3).map(([, on]) => on)).toEqual([false, false, false]);
    expect(shown(vorton()).filter(([, on]) => !on)).toHaveLength(3);
    expect(shown(effect()).every(([, on]) => on)).toBe(true);
  });

  it('draws its arc from the first muzzle', () => {
    const [arc] = effect().stretch;
    delete arc.sourceObject;
    const { layers, stretches } = beamDraws(vorton(), [arc]);
    expect(stretches).toBe(1);
    expect(layers.map(({ place }) => place)).toEqual([[0, 0], [0, 1], [0, 1]]);
  });

  it('keeps a picture that jumps still until the next one', () => {
    const shot = vorton();
    const [stretch] = shot.stretch;
    const offset = parameter(stretch.sourceObject, 'TextureScroll1');
    const frames = scalar([[0, 0], [0.1, 0.25], [0.2, 0.5]], { extrapolationAfter: 1 });
    for (const key of frames.keys) key.interpolation = 0;
    stretch.curveSets.push({
      class: 'TriCurveSet',
      name: 'play_start',
      curves: [frames],
      bindings: [bind(frames, offset, 'value.z')],
    });
    const { times, layers } = beamDraws(shot);
    expect(times.slice(0, 4)).toEqual([0, 0.099, 0.1, 0.199]);
    const rests = layers[0].samples.slice(0, 4).map(({ scrolls }) => scrolls.flat().find(Boolean) ?? 0);
    expect(rests).toEqual([0, 0, 0.25, 0.25]);
  });

  it('wears the colour of no charge, or of the first', () => {
    const coloured = (ranges) => {
      const shot = vorton();
      const [stretch] = shot.stretch;
      const curve = scalar([[0, 0.25], [32, 0.75]]);
      const fresnel = parameter(stretch.sourceObject, 'FresnelFactors');
      stretch.curveSets.push({
        class: 'TriCurveSet',
        name: 'Charge_CS',
        playOnLoad: false,
        ranges,
        curves: [curve],
        bindings: [bind(curve, fresnel, 'value.y')],
      });
      return fresnels(beamDraws(shot))[0];
    };
    expect(coloured([{ name: 'Common' }, { name: 'None', startTime: 32 }])).toBe(0.75);
    expect(coloured([{ name: 'Blue' }, { name: 'White', startTime: 10 }])).toBe(0.25);
  });
});

describe('a beam that opens and then loops', () => {
  const repairer = () => {
    const sourceObject = child('muzzle');
    const grown = scalar([[0, 0], [60, 60]]);
    const wave = scalar([[0, 0.5], [0.5, 1], [1, 0.5]], { extrapolationAfter: 1 });
    const turn = scalar([[0, 0], [4, 1]], { extrapolationAfter: 1 });
    const scroll = parameter(sourceObject, 'TextureScroll1');
    return {
      stretch: [
        {
          class: 'EveStretch',
          sourceObject: { ...sourceObject, class: 'EveTransform' },
          curveSets: [
            {
              class: 'TriCurveSet',
              name: 'play_start',
              playOnLoad: false,
              curves: [grown],
              bindings: [bind(grown, scroll, 'value.x')],
            },
            {
              class: 'TriCurveSet',
              name: 'play_loop',
              playOnLoad: false,
              scale: 2,
              curves: [wave, turn],
              bindings: [
                bind(wave, parameter(sourceObject, 'FresnelFactors'), 'value.y'),
                bind(turn, scroll, 'value.w', { scale: -3 }),
              ],
            },
          ],
        },
      ],
    };
  };

  it('opens for a while and holds one wave of its loop', () => {
    const { phases, times } = beamDraws(repairer());
    expect(phases).toEqual({ start: [0, 6], hold: [6, 6.5] });
    expect(times.at(-1)).toBe(6.5);
    expect(times.every((time, i) => i === 0 || time > times[i - 1])).toBe(true);
  });

  it('turns a scroll that wraps around into a speed', () => {
    const { layers } = beamDraws(repairer());
    const scrolls = layers[0].samples.map((layer) => layer.scrolls.flat());
    expect(scrolls.every((row) => row.includes(-1.5))).toBe(true);
  });
});

describe('shipBeamDraws', () => {
  const beam = (kind) => {
    const stretchObject = child('span');
    const pulse = scalar([[0, 0], [1.5, 1], [3, 0]], { extrapolationAfter: 1 });
    const far = scalar([[0, 0], [10000, 1]]);
    const fresnel = parameter(stretchObject, 'FresnelFactors');
    return {
      class: kind,
      stretchObject,
      curveSets: [
        {
          class: 'TriCurveSet',
          name: 'play_start',
          curves: [pulse, far],
          bindings: [bind(pulse, fresnel, 'value.y'), bind(far, fresnel, 'value.x')],
        },
      ],
    };
  };

  it('pulses over the cycle of the module in the old kind, and at its own pace in the new', () => {
    const phases = (kind) => shipBeamDraws(beam(kind)).phases;
    const pulse = { start: [0, 3], repeats: true };
    expect(phases('EveStretch')).toEqual({ ...pulse, paced: true, bounds: 1.2 });
    expect(phases('EveStretch3')).toEqual({ ...pulse, paced: false, bounds: 1 });
  });

  it('reaches along the back of its art in the old kind, not turned about as for a turret', () => {
    const { layers } = shipBeamDraws(beam('EveStretch'));
    const { frame } = layers[0].samples.find(Boolean);
    expect([frame[10], frame[14]]).toEqual([2, 0.5]);
  });

  it('refuses what is no stretch, or never pulses', () => {
    expect(() => shipBeamDraws({ class: 'EveTransform' })).toThrow('not a stretch');
    expect(() => shipBeamDraws({ ...beam('EveStretch'), curveSets: [] })).toThrow('no pulse');
  });
});

describe('a texture brighter than one', () => {
  it('gives its peak to the layers that use it', () => {
    const dds = Buffer.alloc(128 + 32);
    dds.write('DDS ', 0, 'latin1');
    dds.writeUInt32LE(1, 12);
    dds.writeUInt32LE(2, 16);
    dds.writeUInt32LE(116, 84);
    dds.writeFloatLE(4, 128);
    dds.writeFloatLE(9, 128 + 12);
    expect(floatPeak(dds)).toBe(4);
    const draws = { layers: [{ samples: [{ maps: ['a', 'b'], color: [1, 2, 3] }, null] }] };
    expect(brightened(draws, new Map([['a', 4]])).layers[0].samples).toEqual([
      { maps: ['a', 'b'], color: [4, 8, 12] },
      null,
    ]);
  });
});
