import type { BoosterLook } from './boosters.ts';
import type { AreaColors, SkinColors, SkinMaterial } from './skin.ts';
type Rgb = [number, number, number];

const TRIGLAVIAN_RED: Rgb = [0.0235, 0.0039, 0.0039];
const TRIGLAVIAN_OLIVE_FRESNEL: Rgb = [0.0352, 0.0547, 0.0313];
const TRIGLAVIAN_OLIVE: Rgb = [0.15, 0.14, 0.068];
const TRIGLAVIAN_SALMON_GLOW: Rgb = [4, 1.773, 1.192];
const TRIGLAVIAN_RED_GLOW: Rgb = [2.5, 0.06, 0.02];
const TRIGLAVIAN_ORANGE_FLAME: Rgb = [10.5022, 6.3013, 3.8302];

const near = (a: Rgb, b: readonly number[]) => a.every((value, i) => Math.abs(value - b[i]!) < 0.0005);

const isTriglavianHull = ({ diffuse, fresnel }: SkinMaterial) =>
  near(diffuse, TRIGLAVIAN_RED) && near(fresnel, TRIGLAVIAN_OLIVE_FRESNEL);

const fixedArea = <Area extends AreaColors>(area: Area): Area => ({
  ...area,
  glow: near(TRIGLAVIAN_SALMON_GLOW, area.glow) ? TRIGLAVIAN_RED_GLOW : area.glow,
  materials: area.materials.map((material) =>
    isTriglavianHull(material) ? { ...material, diffuse: TRIGLAVIAN_OLIVE } : material
  ) as Area['materials'],
});

export function fixedColors(colors: SkinColors): SkinColors {
  const { areas } = colors;
  return {
    ...fixedArea(colors),
    ...(areas
      ? { areas: Object.fromEntries(Object.entries(areas).map(([type, area]) => [type, fixedArea(area)])) }
      : {}),
  };
}

export function fixedBoosterLook(look: BoosterLook): BoosterLook {
  if (!near(TRIGLAVIAN_ORANGE_FLAME, look.color)) return look;
  return { ...look, color: [12, 2, 1.6, 0], haloColor: [0.03, 0.006, 0.004, 1] };
}

const TRIGLAVIAN_EFFECT_REDS: ReadonlyArray<readonly [Rgb, Rgb]> = [
  [[1, 0.1412, 0.0471], [1, 0.02, 0.01]],
  [[0.9961, 0.1216, 0.0588], [1, 0.02, 0.01]],
  [[1, 0.0863, 0], [1, 0.02, 0]],
  [[0.2, 0.0282, 0.0094], [0.2, 0.004, 0.002]],
];

export function fixedEffect<Data>(data: Data): Data {
  if (Array.isArray(data)) return (typeof data[0] === 'object' ? data.map(fixedEffect) : data) as Data;
  if (typeof data !== 'object' || data === null) return data;
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      const red = key === 'color' && TRIGLAVIAN_EFFECT_REDS.find(([from]) => near(from, value as number[]));
      return [key, red ? red[1] : fixedEffect(value)];
    })
  ) as Data;
}
