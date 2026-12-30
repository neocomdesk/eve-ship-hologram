import { compose, multiply } from './hologramEffects.mjs';

const RIBBON = 'res:/graphics/effect/managed/space/specialfx/lines3d.fx';
const STILL_CIRCLE = [1, 0, 1, 0];
const FULL_WIDTH = 1;
const LEAST_WIDTH = 2;
const SEGMENTS = 64;
const RADIUS = 100;
const WHITE = [1, 1, 1, 1];

const rowOf = (matrix, row) => matrix.slice(row * 4, row * 4 + 3);
const isPlain = ({ completeness = 1, circleDistort = STILL_CIRCLE }) =>
  completeness === 1 && circleDistort[1] === 0 && circleDistort[3] === 0;

export function lineSetRows(node, world) {
  const { lines = [], brightness = 1, baseColor = WHITE, additiveBatches, lineSet } = node;
  const effect = lineSet?.lineEffect;
  if (effect?.effectFilePath !== RIBBON) return { skipped: ['a line set with another shader'] };
  const map = effect.resources?.find(({ name }) => name === 'TexMap')?.resourcePath;
  if (!map) return { skipped: ['a line set with no texture'] };
  const light = baseColor.map((value) => value * brightness);
  if (light.slice(0, 3).every((value) => value <= 0)) return { skipped: [] };
  const factor = lineSet.lineWidthFactor ?? 1;
  const widthOf = ({ lineWidth = FULL_WIDTH }) => lineWidth * factor;
  const present = lines.filter(
    (line) => line.display !== false && line.display !== 0 && widthOf(line) > 0
  );
  const shown = present.filter((line) => widthOf(line) >= LEAST_WIDTH);
  const circles = shown.filter((line) => line.class === 'EveCircle' && isPlain(line));
  const rows = circles.map((circle) => {
    const frame = multiply(compose(circle.scaling, circle.rotation, circle.translation), world);
    const radius = circle.circleRadius ?? RADIUS;
    return {
      across: rowOf(frame, 0).map((value) => value * radius),
      along: rowOf(frame, 2).map((value) => value * radius),
      at: rowOf(frame, 3),
      segments: Math.round(circle.numSegments ?? SEGMENTS),
      width: widthOf(circle),
      light: light.slice(0, 3),
      flat: additiveBatches ? 0 : light[3],
    };
  });
  return {
    ...(rows.length > 0 ? { lines: { map, rows } } : {}),
    skipped: [
      ...(present.length > shown.length ? ['a line one pixel wide'] : []),
      ...(shown.length > circles.length ? ['a line that is not a circle'] : []),
    ],
  };
}
