import { describe, expect, it } from 'vitest';
import {
  addGlows,
  ENGINE_LAMP,
  MAX_LIGHT_PROFILES,
  MAX_POINT_LIGHTS,
  packPointLights,
  placeRiderLamps,
  pointLightFade,
  PROFILE_SAMPLES,
  SPARE_LIGHTS,
} from './pointLights.ts';
import { placeBone, stillPose } from './pose.ts';
import { skinShaders } from './shaders.ts';

const light = (x: number, level = 1) => [x, 0.1, 0.2, 0.5, level, level / 2, 0];

describe('packPointLights', () => {
  it('splits each light into where it reaches and what it sheds, with room for those added as it plays', () => {
    const packed = packPointLights([...light(1), ...light(2, 4)]);
    expect(packed.count).toBe(2);
    expect(packed.spots).toHaveLength((2 + SPARE_LIGHTS) * 4);
    expect(packed.hues).toHaveLength((2 + SPARE_LIGHTS) * 4);
    expect([...packed.spots.slice(0, 8)].map((value) => Math.round(value * 10) / 10)).toEqual([
      1, 0.1, 0.2, 0.5, 2, 0.1, 0.2, 0.5,
    ]);
    expect([...packed.hues.slice(0, 8)]).toEqual([1, 0.5, 0, 0, 4, 2, 0, 0]);
    expect([...packed.aims.slice(0, 8)]).toEqual([0, 0, 0, -1, 0, 0, 0, -1]);
    expect([...packed.spots.slice(8)].every((value) => value === 0)).toBe(true);
  });

  it('gives plane lights only the slots the other lights leave', () => {
    const plane = [-9, 0.1, 0.2, 0.5, 100, 100, 100, 0];
    const short = packPointLights(light(1), undefined, undefined, undefined, plane);
    expect(short.count).toBe(2);
    expect(short.spots[4]).toBe(-9);
    const full = Array.from({ length: MAX_POINT_LIGHTS }, (_, i) => light(i)).flat();
    const packed = packPointLights(full, undefined, undefined, undefined, plane);
    expect(packed.count).toBe(MAX_POINT_LIGHTS);
    expect([...packed.spots].filter((_, i) => i % 4 === 0)).not.toContain(-9);
  });

  it('keeps the first lights the loop has room for', () => {
    const many = Array.from({ length: MAX_POINT_LIGHTS + 3 }, (_, i) => light(i)).flat();
    const packed = packPointLights(many);
    expect(packed.count).toBe(MAX_POINT_LIGHTS);
    expect(packed.spots[(MAX_POINT_LIGHTS - 1) * 4]).toBe(MAX_POINT_LIGHTS - 1);
  });

  it('has room for every light of a carrier', () => {
    const packed = packPointLights(Array.from({ length: 736 }, (_, i) => light(i)).flat());
    expect(packed.count).toBe(736);
  });

  it('lights nothing for a hull without the key or with an entry it cannot read', () => {
    for (const entry of [undefined, null, [], [1, 2, 3], 'lights', { 0: 1 }, [...light(1), 5]])
      expect(packPointLights(entry).count).toBe(0);
  });

  it('drops a light with no reach, no light, or a number that is not one', () => {
    const packed = packPointLights([
      ...light(1),
      ...[2, 0, 0, 0, 1, 1, 1],
      ...[3, 0, 0, 1, 0, 0, 0],
      ...[4, 0, 0, 1, -1, 1, 1],
      ...[5, 0, 0, 1, Number.NaN, 1, 1],
      ...[6, 0, 0, 1, '1', 1, 1],
      ...light(7),
    ]);
    expect(packed.count).toBe(2);
    expect([packed.spots[0], packed.spots[4]]).toEqual([1, 7]);
  });
});

describe('packPointLights with cones', () => {
  const curve = (level: number) => Array<number>(PROFILE_SAMPLES).fill(level);

  it('aims each lamp by its own index in the entry, past a light it skipped', () => {
    const packed = packPointLights([...light(1), ...[2, 0, 0, 0, 1, 1, 1], ...light(3)], {
      aims: [0, 2, 0, 0, 0, 0, 0, -1, 1, 0, 0, 1],
      profiles: [curve(0.5), curve(1)],
    });
    expect(packed.count).toBe(2);
    expect([...packed.aims.slice(0, 8)]).toEqual([0, 1, 0, 0, 1, 0, 0, 1]);
    expect(packed.profiles[0]).toBe(0.5);
    expect(packed.profiles[PROFILE_SAMPLES]).toBe(1);
    expect(packed.profiles).toHaveLength(MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
  });

  it('lights a lamp all round when its cone cannot be read', () => {
    const omni = [0, 0, 0, -1];
    const lamps = [...light(1), ...light(2), ...light(3)];
    const aims = [0, 1, 0, 1, Number.NaN, 1, 0, 0, 0, 0, 0, 0];
    const packed = packPointLights(lamps, { aims, profiles: [curve(1)] });
    expect([...packed.aims.slice(0, 12)]).toEqual([...omni, ...omni, ...omni]);
    for (const cones of [
      null,
      'x',
      { aims: [0, 1, 0, 0] },
      { aims: [0, 1, 0, 0], profiles: [[1]] },
    ])
      expect([...packPointLights(light(1), cones).aims.slice(0, 4)]).toEqual(omni);
  });
});

describe('packPointLights with spotlight lights', () => {
  const spot = (x: number, level = 1) => [x, 0, 0, 0.5, level, 0, 0, 0, 0, 2, 0.8, 0.9];

  it('adds each spot after the point lights, aimed along its axis and with the cosines of its cone', () => {
    const packed = packPointLights(light(1), undefined, spot(2));
    expect(packed.count).toBe(2);
    expect([...packed.spots.slice(4, 8)]).toEqual([2, 0, 0, 0.5]);
    expect([...packed.hues.slice(4, 8)]).toEqual([1, 0, 0, 0]);
    expect([...packed.aims.slice(0, 8)]).toEqual([0, 0, 0, -1, 0, 0, 1, -1]);
    expect([...packed.spreads.slice(0, 8)].map((value) => Math.round(value * 10) / 10)).toEqual([
      0, 0, 0, 0, 0.8, 0.9, 0, 0,
    ]);
  });

  it('keeps the brightest of both kinds when they pass the loop', () => {
    const points = Array.from({ length: MAX_POINT_LIGHTS }, (_, i) => light(i, 2)).flat();
    const packed = packPointLights(points, undefined, [...spot(-100, 5), ...spot(-101, 1)]);
    expect(packed.count).toBe(MAX_POINT_LIGHTS);
    expect(packed.spots[0]).toBe(-100);
    expect([...packed.spots].includes(-101)).toBe(false);
  });

  it('drops a spot it cannot read', () => {
    for (const spots of [[...spot(1), 3], [1, 0, 0, 0.5, 1, 0, 0, 0, 0, 0, 0.8, 0.9], 'x'])
      expect(packPointLights(undefined, undefined, spots).count).toBe(0);
  });
});

describe('the point lights of the hull shader', () => {
  it('falls off as the game does: 1 / d - 1 / radius, with d in metres, and no gain or ceiling', () => {
    const fragment = skinShaders[1];
    expect(fragment).toContain('float rim = 1.0 / (spot.w * size + 0.001);');
    expect(fragment).toContain('(1.0 / (span * size + 0.001) - rim)');
    expect(fragment).not.toContain('POINT_GAIN');
    expect(fragment).not.toContain('cappedLight');
  });

  it('dims a light near its glowing core by 1 - min(inner / d, 0.8) and widens its highlight by that to the fourth', () => {
    const [, fragment] = skinShaders;
    expect(fragment).toContain('float glow = clamp(hue.w * spot.w / span, 0.0, MOST_GLOW);');
    expect(fragment).toContain('float widened = glow * glow * glow * glow;');
    expect(fragment).toContain('fall * (1.0 - glow) * nl');
    expect(fragment).toContain('min(roughness * roughness + widened, 1.0)');
  });

  it('keeps the lights fixed to the hull off the parts that move, as nothing shadows them, and lets the lights that ride a part reach them', () => {
    expect(skinShaders[0]).toContain('lampLit = bone < 0.5 ? 1.0 : 0.0;');
    expect(skinShaders[1]).toContain('dot(normal, toLight) * max(lampLit, rides)');
  });
});

describe('packPointLights with glowing cores', () => {
  const spot = [0, 0, 0, 1, 3, 3, 3, 0, 0, 1, 0.5, 0.9];
  const plane = [9, 0, 0, 1, 1, 1, 1, 0];
  const core = (packed: ReturnType<typeof packPointLights>, slot: number) =>
    Math.round(packed.spreads[slot * 4 + 3]! * 100) / 100;

  it('gives every kind of light its own, past a light it skipped', () => {
    const packed = packPointLights(
      [...light(1, 0), ...light(2, 9)],
      null,
      spot,
      [...spot, 4],
      plane,
      light(5),
      { points: [0.9, 0.1], spots: [0.2], riders: [0.3], planes: [0.4], extra: [0.5] }
    );
    expect(packed.count).toBe(5);
    expect([0, 1, 2, 3, 4].map((slot) => core(packed, slot))).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
  });

  it('draws files built before the cores as it did, and ignores a list of another length', () => {
    const before = packPointLights(light(1), null, spot);
    expect([core(before, 0), core(before, 1)]).toEqual([0, 0]);
    const wrong = packPointLights(light(1), null, spot, null, null, null, { points: [0.5, 0.5] });
    expect(wrong).toEqual(before);
  });

  it('marks the lights the engines throw, which grow in reach and brightness with their burn', () => {
    const packed = packPointLights(light(1), null, null, null, null, light(5), { extra: [ENGINE_LAMP] });
    expect([core(packed, 0), core(packed, 1)]).toEqual([0, ENGINE_LAMP]);
    expect(core(pointLightFade(packed, packed)(0.5), 1)).toBe(ENGINE_LAMP);
    const [, fragment] = skinShaders;
    expect(fragment).toContain('? engineGain : 1.0;');
    expect(fragment).toContain('spot.w *= gain;');
    expect(fragment).toContain('bounced * (gain * fall');
  });

  it('ranks by what the core leaves and keeps the core while siege blends in', () => {
    const packed = packPointLights(light(1, 4), null, spot, null, null, null, { points: [1] });
    expect([core(packed, 0), core(packed, 1)]).toEqual([0, 1]);
    expect(core(pointLightFade(packed, packed)(0.5), 1)).toBe(1);
  });
});

describe('packPointLights with lamps on moving parts', () => {
  const rider = (x: number, part: number, level = 1) => [
    x, 0, 0, 0.5, level, 0, 0, 1, 0, 0, 0.8, 0.9, part,
  ];

  it('packs a riding lamp like a spot and lists its slot and part', () => {
    const packed = packPointLights(undefined, undefined, undefined, rider(1, 3));
    expect(packed.count).toBe(1);
    expect([...packed.spots.slice(0, 4)]).toEqual([1, 0, 0, 0.5]);
    expect(packed.riders).toEqual([{ slot: 0, part: 3, spot: [1, 0, 0], aim: [1, 0, 0] }]);
    expect(packed.spreads[2]).toBe(1);
  });

  it('drops a riding lamp with no part or a part that is not a whole number', () => {
    for (const part of [0, -1, 1.5])
      expect(packPointLights(undefined, undefined, undefined, rider(1, part)).count).toBe(0);
    expect(packPointLights(undefined, undefined, undefined, rider(1, 2).slice(0, 12)).count).toBe(0);
  });

  it('lists only the riders the loop kept, at the slot they were sorted to', () => {
    const points = Array.from({ length: MAX_POINT_LIGHTS }, (_, i) => light(i, 2)).flat();
    const packed = packPointLights(points, undefined, undefined, [
      ...rider(100, 4, 5),
      ...rider(101, 5, 1),
    ]);
    expect(packed.riders).toEqual([{ slot: 0, part: 4, spot: [100, 0, 0], aim: [1, 0, 0] }]);
  });
});

describe('placeRiderLamps', () => {
  const half = Math.SQRT1_2;

  it('moves each riding lamp and its aim with its part, in hull units', () => {
    const packed = packPointLights(undefined, undefined, undefined, [
      1, 0, 0, 0.5, 1, 0, 0, 1, 0, 0, 0.8, 0.9, 1,
    ]);
    const pose = stillPose(2);
    placeBone(pose, 1, 0, 0, half, half, 0, 0, 0, 0, 0, 0);
    placeRiderLamps(packed, pose, [10, 0, 0], 2);
    expect([...packed.spots.slice(0, 4)].map((value) => Math.round(value * 1e5) / 1e5)).toEqual([
      -5, 6, 0, 0.5,
    ]);
    expect([...packed.aims.slice(0, 4)].map((value) => Math.round(value * 1e5) / 1e5)).toEqual([
      0, 1, 0, -1,
    ]);
  });

  it('puts a lamp back where it was when its part is at rest', () => {
    const packed = packPointLights(undefined, undefined, undefined, [
      1, 2, 3, 0.5, 1, 0, 0, 0, 0, 1, 0.8, 0.9, 1,
    ]);
    const pose = stillPose(2);
    placeBone(pose, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0);
    placeRiderLamps(packed, pose, [1, 1, 1], 3);
    placeRiderLamps(packed, stillPose(2), [1, 1, 1], 3);
    expect([...packed.spots.slice(0, 3)]).toEqual([1, 2, 3]);
    expect([...packed.aims.slice(0, 3)]).toEqual([0, 0, 1]);
  });
});

describe('spotlights with a light profile', () => {
  const curve = (value: number) => Array<number>(PROFILE_SAMPLES).fill(value);
  const spot = (x: number, level: number) => [x, 0, 0, 0.5, level, 0, 0, 0, 0, 1, 0.5, 1];
  const pack = (cones: unknown, entry = [...spot(1, 9), ...spot(2, 5)]) =>
    packPointLights(undefined, undefined, entry, undefined, undefined, undefined, {}, { spots: cones });
  const near = (values: Float32Array, expected: number[]) =>
    expected.forEach((value, i) => expect(values[i]).toBeCloseTo(value, 5));

  it('gives a spotlight both its cone and its profile', () => {
    const packed = pack({ profiles: [curve(1), curve(2)], of: [1, -1] });
    near(packed.aims.subarray(0, 8), [0, 0, 1, 0, 0, 0, 1, -1]);
    near(packed.spreads.subarray(0, 2), [0.5, 1]);
    expect([...packed.profiles.subarray(0, PROFILE_SAMPLES)]).toEqual(curve(2));
  });

  it('holds the point lights\' profiles beside its own, one slot for a curve both use', () => {
    const packed = packPointLights(
      [0, 0, 0, 1, 7, 0, 0],
      { aims: [0, 1, 0, 0], profiles: [curve(3)] },
      [...spot(1, 9), ...spot(2, 5)],
      undefined,
      undefined,
      undefined,
      {},
      { spots: { profiles: [curve(3), curve(4)], of: [1, 0] } }
    );
    expect([3, 7, 11].map((at) => packed.aims[at])).toEqual([0, 1, 1]);
  });

  it('keeps the cone alone when the key is missing or cannot be read', () => {
    for (const cones of [undefined, null, 'x', { of: [0] }, { profiles: [[1]], of: [0] }]) {
      expect(pack(cones).aims[3]).toBe(-1);
    }
  });
});

describe('pointLightFade', () => {
  const rest = packPointLights([0, 0, 0, 1, 0.4, 0, 0, 1, 0, 0, 1, 0, 0.2, 0]);
  const siege = packPointLights([0, 0, 0, 1, 0.8, 0, 0, 2, 0, 0, 1, 0, 0, 0.6]);

  it('mixes a lamp both lists hold and fades in and out those only one holds', () => {
    const { count, hues } = pointLightFade(rest, siege)(0.5);
    expect(count).toBe(3);
    const shown = Array.from({ length: count }, (_, i) =>
      [...hues.subarray(i * 4, i * 4 + 3)].map((value) => Number(value.toFixed(2)))
    );
    expect(shown).toEqual([
      [0.6, 0, 0],
      [0, 0.1, 0],
      [0, 0, 0.3],
    ]);
  });

  it('only recolours the lights as it goes, so their places are found once', () => {
    const fade = pointLightFade(rest, siege);
    const before = fade(0.25);
    expect(fade(0.75)).toBe(before);
    expect(before.hues[0]).toBeCloseTo(0.7, 5);
  });

  it('keeps the lights pulsing as they fade, each list on its own waves', () => {
    const swaying = (level: number, rate: number) =>
      packPointLights([0, 0, 0, 1, level, 0, 0], null, null, null, null, null, {}, {}, {
        signals: [['*', 't', rate]],
        points: [[0, 0, 0, 1]],
      });
    const [from, to] = [swaying(1, 2), swaying(10, 3)];
    from.live!.apply(5);
    const mid = pointLightFade(from, to)(0.25);
    expect(mid.live!.apply(2)).toBe(true);
    expect(mid.hues[0]).toBeCloseTo(0.75 * 4 + 0.25 * 60);
    expect(mid.live!.apply(2)).toBe(false);
    expect(mid.live!.apply(0)).toBe(true);
    expect(mid.hues[0]).toBeCloseTo(0.75 + 2.5);
    expect(pointLightFade(rest, siege)(0.5).live).toBeNull();
  });
});

describe('addGlows', () => {
  it('lights the free places after the ship lights, and no more than there are', () => {
    const packed = packPointLights([...light(1), ...light(2)]);
    const glow = { spot: [3, 0, 0, 0.5], hue: [4, 2, 0], inner: 0.5 };
    expect(addGlows(packed, [glow])).toBe(3);
    expect([...packed.spots.subarray(8, 12)]).toEqual([3, 0, 0, 0.5]);
    expect([...packed.hues.subarray(8, 11)]).toEqual([4, 2, 0]);
    expect([...packed.aims.subarray(8, 12)]).toEqual([0, 0, 0, -1]);
    expect([...packed.spreads.subarray(8, 12)]).toEqual([0, 0, 0, 0.5]);
    expect(packed.count).toBe(2);
    expect(addGlows(packed, Array(99).fill(glow))).toBe(2 + SPARE_LIGHTS);
    expect(addGlows(packed, [])).toBe(2);
  });
});

describe('light waves', () => {
  const lights = [0, 0, 0, 1, 4, 2, 0, 0, 0, 1, 1, 6, 6, 6];
  const waves = { signals: ['t', ['*', 't', 2]], points: [[1, 0.5, 0, 0.25, 1, 1]] };
  const packed = () =>
    packPointLights(lights, null, null, null, null, null, {}, {}, waves);

  it('sways the light a wave names and leaves the others, their places and their reach', () => {
    const { live, hues, spots } = packed();
    const before = [...spots];
    expect(live?.apply(2)).toBe(true);
    expect([...hues.subarray(0, 8)]).toEqual([4, 2, 0, 0, 30, 30, 30, 0]);
    expect([...spots]).toEqual(before);
    live?.apply(0);
    expect([...hues.subarray(4, 7)]).toEqual([6, 6, 6]);
  });

  it('holds every light still without waves it can read', () => {
    expect(packPointLights(lights).live).toBeNull();
    const odd = { signals: ['t'], points: ['x', [0], [0, 'a', 0, 1]] };
    expect(packPointLights(lights, null, null, null, null, null, {}, {}, odd).live).toBeNull();
  });
});
