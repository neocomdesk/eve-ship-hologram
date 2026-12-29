import { describe, expect, it } from 'vitest';
import { sailsEntry, sailsOf } from './hologramSails.mjs';

const sail = (tile, map = 'res:/sail.dds') => ({
  shader: 'quad/quadsailsv5.fx',
  parameters: [{ name: 'SailsDetailData', value: [tile, 1.5, 0.15, 0.65] }],
  textures: [{ name: 'SailsDetailMap', resFilePath: map }],
});

describe('sail areas', () => {
  it('numbers each distinct weave from one and leaves other areas at zero', () => {
    const areas = [{ shader: 'quad/quadv5.fx' }, sail(40), sail(40), sail(80)];
    const { sets, idOf } = sailsOf(areas);
    expect(sets).toEqual([
      [40, 1.5, 'res:/sail.dds'],
      [80, 1.5, 'res:/sail.dds'],
    ]);
    expect(areas.map(idOf)).toEqual([0, 1, 1, 2]);
  });

  it('names the converted file, or none when the texture was lost', () => {
    const files = new Map([['res:/sail.dds', 'sail.webp']]);
    const { sets } = sailsOf([sail(40), sail(40, 'res:/gone.dds')]);
    expect(sailsEntry({ sets, runs: [[1, 2]] }, files)).toEqual({
      sets: [
        [40, 1.5, 'sail.webp'],
        [40, 1.5, null],
      ],
      runs: [[1, 2]],
    });
  });
});
