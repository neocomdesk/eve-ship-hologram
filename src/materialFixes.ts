import type { AreaColors, SkinColors, SkinMaterial } from "./skin.ts";
type Rgb = [number, number, number];

const TRIGLAVIAN_RED: Rgb = [0.0235, 0.0039, 0.0039];
const TRIGLAVIAN_OLIVE_FRESNEL: Rgb = [0.0352, 0.0547, 0.0313];
const TRIGLAVIAN_OLIVE: Rgb = [0.12, 0.11, 0.062];

const near = (a: Rgb, b: Rgb) =>
  a.every((value, i) => Math.abs(value - b[i]!) < 0.0005);

const isTriglavianHull = ({ diffuse, fresnel }: SkinMaterial) =>
  near(diffuse, TRIGLAVIAN_RED) && near(fresnel, TRIGLAVIAN_OLIVE_FRESNEL);

const fixedArea = <Area extends AreaColors>(area: Area): Area => ({
  ...area,
  materials: area.materials.map((material) =>
    isTriglavianHull(material)
      ? { ...material, diffuse: TRIGLAVIAN_OLIVE }
      : material,
  ) as Area["materials"],
});

export function fixedColors(colors: SkinColors): SkinColors {
  const { areas } = colors;
  return {
    ...fixedArea(colors),
    ...(areas
      ? {
          areas: Object.fromEntries(
            Object.entries(areas).map(([type, area]) => [
              type,
              fixedArea(area),
            ]),
          ),
        }
      : {}),
  };
}
