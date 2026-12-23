import { describe, expect, it } from "vitest";
import { fixedColors } from "./materialFixes.ts";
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
