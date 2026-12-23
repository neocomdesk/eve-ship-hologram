import { describe, expect, it } from "vitest";
import type { BoosterLook } from './boosters.ts';
import { fixedBoosterLook, fixedColors, fixedEffect } from "./materialFixes.ts";
import type { SkinColors, SkinMaterial } from "./skin.ts";

const grey: SkinMaterial = {
  diffuse: [0.004, 0.004, 0.004],
  fresnel: [0.05, 0.05, 0.05],
  dust: [0, 0, 0],
  gloss: 0.6,
};
const redOlive: SkinMaterial = {
  diffuse: [0.0235, 0.0039, 0.0039],
  fresnel: [0.0352, 0.0547, 0.0313],
  dust: [0.0078, 0.0039, 0],
  gloss: 0.364,
};
const colors = (materials: SkinMaterial[]): SkinColors => ({
  materials: materials as SkinColors["materials"],
  glow: [1, 1, 1],
});

describe("fixedColors", () => {
  it("turns the Triglavian hull material olive and keeps its other values", () => {
    const [, , fixed] = fixedColors(
      colors([grey, grey, redOlive, grey]),
    ).materials;
    expect(fixed.diffuse[0]).toBeCloseTo(0.15);
    expect(fixed.diffuse[2]).toBeCloseTo(0.068);
    expect(fixed.fresnel).toEqual(redOlive.fresnel);
    expect(fixed.gloss).toBe(0.364);
  });

  it("fixes the same material inside an area", () => {
    const input = {
      ...colors([grey, grey, grey, grey]),
      areas: { 3: colors([redOlive, grey, grey, grey]) },
    };
    expect(fixedColors(input).areas?.[3]?.materials[0].diffuse[0]).toBeCloseTo(
      0.15,
    );
  });

  it("leaves every other material, such as a SKIN, as it was", () => {
    const input = colors([
      grey,
      grey,
      { ...redOlive, diffuse: [0.3, 0.1, 0.1] },
      grey,
    ]);
    expect(fixedColors(input).materials).toEqual(input.materials);
  });
});

describe('Triglavian reds', () => {
  it('turns the salmon glow red and leaves other glows', () => {
    const salmon = { ...colors([grey, grey, grey, grey]), glow: [4, 1.773, 1.192] as [number, number, number] };
    expect(fixedColors(salmon).glow).toEqual([2.5, 0.06, 0.02]);
    expect(fixedColors(colors([grey, grey, grey, grey])).glow).toEqual([1, 1, 1]);
  });

  it('reddens only the Triglavian engine flame', () => {
    const triglavian = { color: [10.5022, 6.3013, 3.8302, 0] } as BoosterLook;
    const caldari = { color: [10.5882, 13.1765, 15, 0] } as BoosterLook;
    expect(fixedBoosterLook(triglavian).color).toEqual([12, 2, 1.6, 0]);
    expect(fixedBoosterLook(caldari)).toBe(caldari);
  });
});

describe('fixedEffect', () => {
  it('reddens the Triglavian core layers and leaves the rest', () => {
    const file = [{ meshes: [{ vertices: [1, 2, 3] }], layers: [{ color: [1, 0.1412, 0.0471] }, { color: [0, 0, 1] }] }];
    const [set] = fixedEffect(file);
    expect(set!.layers.map((layer) => layer.color)).toEqual([[1, 0.02, 0.01], [0, 0, 1]]);
    expect(set!.meshes[0]!.vertices).toEqual([1, 2, 3]);
  });
});
