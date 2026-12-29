import { describe, expect, it } from 'vitest';
import {
  blendPointLights,
  cappedLight,
  MAX_LIGHT_PROFILES,
  MAX_POINT_LIGHTS,
  packPointLights,
  placeRiderLamps,
  POINT_KNEE,
  POINT_PEAK,
  PROFILE_SAMPLES,
} from './pointLights.ts';
import { placeBone, stillPose } from './pose.ts';
import { skinShaders } from './shaders.ts';

const light = (x: number, level = 1) => [x, 0.1, 0.2, 0.5, level, level / 2, 0];

describe('packPointLights', () => {
  it('splits each light into where it reaches and what it sheds, padded to the loop', () => {
    const packed = packPointLights([...light(1), ...light(2, 4)]);
    expect(packed.count).toBe(2);
    expect(packed.spots).toHaveLength(MAX_POINT_LIGHTS * 4);
    expect(packed.hues).toHaveLength(MAX_POINT_LIGHTS * 4);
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

  it('has room for 40 lights', () => {
    const packed = packPointLights(Array.from({ length: 40 }, (_, i) => light(i)).flat());
    expect(packed.count).toBe(40);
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
    expect(packed.block).toHaveLength(MAX_POINT_LIGHTS * 16 + MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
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
    const packed = packPointLights(points, undefined, [...spot(100, 5), ...spot(101, 1)]);
    expect(packed.count).toBe(MAX_POINT_LIGHTS);
    expect(packed.spots[0]).toBe(100);
    expect([...packed.spots].includes(101)).toBe(false);
  });

  it('drops a spot it cannot read', () => {
    for (const spots of [[...spot(1), 3], [1, 0, 0, 0.5, 1, 0, 0, 0, 0, 0, 0.8, 0.9], 'x'])
      expect(packPointLights(undefined, undefined, spots).count).toBe(0);
  });
});

describe('cappedLight', () => {
  const most = (light: readonly number[]) => Math.max(...light);

  it('leaves darkness and any light up to the knee as it is', () => {
    expect(cappedLight([0, 0, 0])).toEqual([0, 0, 0]);
    expect(cappedLight([0.1, 0.3, POINT_KNEE])).toEqual([0.1, 0.3, POINT_KNEE]);
  });

  it('is continuous at the knee', () => {
    expect(most(cappedLight([0, 0, POINT_KNEE + 1e-6]))).toBeCloseTo(POINT_KNEE, 5);
  });

  it('keeps rising past the knee and never passes the peak', () => {
    const levels = [0.6, 0.8, 1, 2, 8, 100, 5000].map((level) => most(cappedLight([level, 0, 0])));
    for (let i = 1; i < levels.length; i++)
      expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]!);
    expect(levels[0]).toBeGreaterThan(POINT_KNEE);
    expect(levels[0]).toBeLessThan(0.6);
    expect(Math.max(...levels)).toBeLessThanOrEqual(POINT_PEAK);
    expect(levels.at(-1)).toBeCloseTo(POINT_PEAK, 6);
  });

  it('limits a light of one colour as it does a white one, by its brightest channel', () => {
    expect(most(cappedLight([40, 0, 0]))).toBeCloseTo(most(cappedLight([40, 40, 40])), 9);
  });

  it('keeps the hue: every channel is scaled alike', () => {
    const [red, green, blue] = cappedLight([3, 1.5, 0.75]) as [number, number, number];
    expect(red / green).toBeCloseTo(2, 9);
    expect(green / blue).toBeCloseTo(2, 9);
  });

  it('is the limit the hull shader applies, with the same knee and peak', () => {
    const fragment = skinShaders[1];
    expect(fragment).toContain(`const float POINT_KNEE = ${POINT_KNEE.toFixed(4)};`);
    expect(fragment).toContain(`const float POINT_PEAK = ${POINT_PEAK.toFixed(4)};`);
    expect(fragment).toContain('float most = max(shed.r, max(shed.g, shed.b));');
    expect(fragment).toContain('return cappedLight(lit * surface * (POINT_GAIN / PI));');
  });

  it('lights only the still hull, not the parts that move, as nothing shadows a light', () => {
    expect(skinShaders[0]).toContain('lampLit = bone < 0.5 ? 1.0 : 0.0;');
    expect(skinShaders[1]).toContain(
      'light += lampLit * pointLit((diffuse + fresnel) * clean + (dustyDiffuse + dustyFresnel) * dirt, normal);'
    );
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

describe('blendPointLights', () => {
  const rest = packPointLights([0, 0, 0, 1, 0.4, 0, 0, 1, 0, 0, 1, 0, 0.2, 0]);
  const siege = packPointLights([0, 0, 0, 1, 0.8, 0, 0, 2, 0, 0, 1, 0, 0, 0.6]);

  it('mixes a lamp both lists hold and fades in and out those only one holds', () => {
    const { count, hues } = blendPointLights(rest, siege, 0.5);
    expect(count).toBe(3);
    const shown = Array.from({ length: count }, (_, i) =>
      [...hues.subarray(i * 4, i * 4 + 3)].map((value) => Number(value.toFixed(2)))
    );
    expect(shown).toEqual([
      [0.6, 0, 0],
      [0, 0, 0.3],
      [0, 0.1, 0],
    ]);
  });
});
