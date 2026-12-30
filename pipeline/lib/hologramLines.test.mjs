import { describe, expect, it } from 'vitest';
import { effectTextures, effectEntry } from './hologramEffectEntry.mjs';
import { compose, effectDraws } from './hologramEffects.mjs';
import { lineSetRows } from './hologramLines.mjs';

const lineEffect = {
  effectFilePath: 'res:/graphics/effect/managed/space/specialfx/lines3d.fx',
  resources: [{ name: 'TexMap', resourcePath: 'res:/gradient.dds' }],
};
const circle = (over = {}) => ({
  class: 'EveCircle',
  circleRadius: 10,
  lineWidth: 5,
  translation: [1, 2, 3],
  ...over,
});
const set = (over = {}) => ({
  class: 'EveChildLineSet',
  brightness: 0.5,
  baseColor: [0.2, 0.4, 0.6, 1],
  lines: [circle()],
  lineSet: { lineEffect },
  ...over,
});

describe('lineSetRows', () => {
  it('reads a circle as its two spokes, its place, its width and its colour', () => {
    const { lines, skipped } = lineSetRows(set(), compose());
    expect(skipped).toEqual([]);
    expect(lines).toEqual({
      map: 'res:/gradient.dds',
      rows: [
        {
          across: [10, 0, 0],
          along: [0, 0, 10],
          at: [1, 2, 3],
          segments: 64,
          width: 5,
          light: [0.1, 0.2, 0.3],
          flat: 0.5,
        },
      ],
    });
  });

  it('draws nothing for a circle with no width or a set with no light', () => {
    expect(lineSetRows(set({ lines: [circle({ lineWidth: 0 })] }), compose()).lines).toBeUndefined();
    expect(lineSetRows(set({ brightness: 0 }), compose()).lines).toBeUndefined();
  });

  it('names a line that is not a circle', () => {
    const { lines, skipped } = lineSetRows(set({ lines: [{ class: 'EveBezierCurve', lineWidth: 3 }] }), compose());
    expect(lines).toBeUndefined();
    expect(skipped).toEqual(['a line that is not a circle']);
  });

  it('names a line too thin to be seen', () => {
    const { lines, skipped } = lineSetRows(set({ lines: [circle({ lineWidth: 1 })] }), compose());
    expect(lines).toBeUndefined();
    expect(skipped).toEqual(['a line one pixel wide']);
  });

  it('is written in hull units under a key of its own', () => {
    const root = { class: 'EveChildContainer', objects: [set({ additiveBatches: true })] };
    const draws = effectDraws(root);
    expect(effectTextures([draws])).toEqual(['res:/gradient.dds']);
    const files = new Map([['res:/gradient.dds', 'gradient']]);
    const { entry } = effectEntry(draws, new Map(), files, [1, 1, 1], 2);
    expect(entry.lines).toEqual([
      { map: 'gradient', rows: [[5, 0, 0, 0, 0, 5, 0, 0.5, 1, 64, 5, 0.1, 0.2, 0.3, 0]] },
    ]);
  });
});
