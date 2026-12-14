import { describe, expect, it } from 'vitest';
import { LIGHT_VALUES, MAX_LIGHTS, lightHues, packLights } from './lights.ts';
import type { Light } from './skin.ts';

const light = (x: number, kind = 7): Light => [x, 2, 3, 0.5, kind, 0.25, 0.75];

describe('packLights', () => {
  it('packs a place, a look and a hue for each light, following no bone', () => {
    expect([...packLights([light(1), light(4)], [[0.5, 0.25, 1]])]).toEqual([
      1, 2, 3, 0.5, 7, 0.25, 0.75, 0, 0.5, 0.25, 1, 0, 4, 2, 3, 0.5, 7, 0.25, 0.75, 0, 0, 0, 0, 0,
    ]);
  });

  it('keeps as many as a ship may carry', () => {
    const many = Array.from({ length: MAX_LIGHTS + 3 }, (_, i) => light(i));
    expect(packLights(many, [])).toHaveLength(MAX_LIGHTS * LIGHT_VALUES);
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
