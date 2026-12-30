import { describe, expect, it } from 'vitest';
import { LIGHT_VALUES, MAX_LIGHTS, lightHues, lightSizes, packLights } from './lights.ts';
import { lightShaders } from './shaders.ts';
import type { Light } from './skin.ts';

const light = (x: number, kind = 7): Light => [x, 2, 3, 0.5, kind, 0.25, 0.75];

describe('packLights', () => {
  it('packs a place, a look and a hue for each light, following no bone', () => {
    expect([
      ...packLights([light(1), light(4)], [[0.5, 0.25, 1]], [0.125, 0.5, 0, 1, 0.25, 1, 0.5, 1]),
    ]).toEqual([
      1, 2, 3, 0.125, 0.5, 0.25, 0.75, 0, 0.5, 0.25, 1, 0, 4, 2, 3, 0.25, 1, 0.25, 0.75, 0, 0, 0, 0, 0.5,
    ]);
  });

  it('keeps as many as a ship may carry', () => {
    const many = Array.from({ length: MAX_LIGHTS + 3 }, (_, i) => light(i));
    expect(packLights(many, [])).toHaveLength(MAX_LIGHTS * LIGHT_VALUES);
  });
});

describe('lightSizes', () => {
  it('gives each light of a run the least and the most it measures, and its falloff', () => {
    expect(lightSizes([light(1), light(2), light(3)], [1, 2, 0, 2, 3, 4, 0.5, 1])).toEqual([
      [1, 2, 0],
      [1, 2, 0],
      [3, 4, 0.5],
    ]);
  });

  it.each([null, [1, 2, 0, 1], [1, 2, 0, 9], [1, NaN, 0, 2], 'x'])(
    'keeps one guessed size where the runs are missing or do not fit the lights: %j',
    (runs) => {
      const [first] = lightSizes([light(1), light(2)], runs);
      expect(first![0]).toBeCloseTo(0.0224, 9);
      expect(first![1]).toBe(first![0]);
    }
  );
});

describe('lightShaders', () => {
  it("grow a light to its most in a flash, fall off and thin out small ones as the game's do", () => {
    const [vertex, fragment] = lightShaders;
    expect(vertex).toContain('0.5 * mix(place.w, shine.x, flash) * pow(abs(seen.z) * size, tint.w)');
    expect(fragment).toContain('4.5 * pow(1.1 / (1.0 + 10.0 * off) - 0.1, 1.5)');
    expect(fragment).toContain('max(1.0 - fwidth(across), 0.0)');
  });
});

describe('lightHues', () => {
  const palette: [number, number, number][] = [
    [0.2, 0.4, 0.6],
    [0, 0, 0],
    [2, 1, 0.5],
  ];

  it('takes the faction colour of the light colour type', () => {
    expect(lightHues([light(0, 0), light(0, 1)], palette, null)).toEqual([
      [0.2, 0.4, 0.6],
      [0, 0, 0],
    ]);
  });

  it('scales by intensity, then desaturates toward the luminance, then clamps to 0..1', () => {
    const [scaled, grey, clamped] = lightHues(
      [light(0, 0), light(0, 0), light(0, 2)],
      palette,
      [
        [0.5, 1],
        [1, 0],
        [1, 1],
      ]
    );
    expect(scaled).toEqual([0.1, 0.2, 0.3]);
    const lum = 0.2 * 0.299 + 0.4 * 0.587 + 0.6 * 0.114;
    grey!.forEach((value) => expect(value).toBeCloseTo(lum, 6));
    expect(clamped).toEqual([1, 1, 0.5]);
  });

  it('is black for a colour type the faction lacks', () => {
    expect(lightHues([light(0, 30)], palette, null)).toEqual([[0, 0, 0]]);
  });

  it('keeps the old red, orange and white without the faction colours', () => {
    expect(lightHues([light(0, 1), light(0, 7), light(0, 0)], undefined, null)).toEqual([
      [1, 0.12, 0.08],
      [1, 0.7, 0.35],
      [0.78, 0.9, 1],
    ]);
  });
});
