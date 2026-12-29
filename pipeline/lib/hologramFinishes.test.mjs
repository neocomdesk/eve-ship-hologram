import { describe, expect, it } from 'vitest';
import { finishesEntry, finishesOf } from './hologramFinishes.mjs';

const textures = (names) => names.map((name) => ({ name, resFilePath: `res:/${name}.dds` }));

const sail = (tile) => ({
  shader: 'quad/quadsailsv5.fx',
  parameters: [{ name: 'SailsDetailData', value: [tile, 1.5, 0.15, 0.65] }],
  textures: textures(['SailsDetailMap']),
});

const detail = (shader, names, parameters) => ({
  shader,
  parameters,
  textures: textures(names),
});

describe('area finishes', () => {
  it('numbers each distinct finish from one and leaves other areas at zero', () => {
    const areas = [{ shader: 'quad/quadv5.fx' }, sail(40), sail(40), sail(80)];
    const { sets, idOf } = finishesOf(areas, new Map());
    expect(sets.map((set) => set.sail)).toEqual([
      [40, 1.5],
      [80, 1.5],
    ]);
    expect(areas.map(idOf)).toEqual([0, 1, 1, 2]);
  });

  it('reads three detail maps with their alpha, on the shader defaults', () => {
    const area = detail(
      'quad/quaddetailv5.fx',
      ['Detail1Map', 'Detail2Map', 'Detail3Map'],
      [{ name: 'Detail1Data', value: [5, 0.8, 0, 0] }]
    );
    const [set] = finishesOf([area], new Map()).sets;
    expect(set.detail).toEqual([
      [5, 0.8, 0, 0],
      [1, 1, 0, 0],
      [1, 1, 0, 0],
    ]);
    expect(set).toMatchObject({ selector: [1, 1, 1, 1], albedo: [0, 0, 0] });
    expect(set.maps[0]).toBe('res:/Detail1Map.dds#alpha');
  });

  it('samples the second heat map twice, the second time at its secondary tiling', () => {
    const area = detail(
      'quad/quadheatdetailv5.fx',
      ['Detail1Map', 'Detail2Map'],
      [{ name: 'SecondaryDetail2Data', value: [10, 0.2, 0.5, 0.25] }]
    );
    const defaults = new Map([['quad/quadheatdetailv5.fx', { DetailSelector: [0, 0, 1, 0] }]]);
    const [set] = finishesOf([area], defaults).sets;
    expect(set.detail[2]).toEqual([10, 1, 0.5, 0.25]);
    expect(set.selector).toEqual([0, 0, 1, 0]);
    expect(set.maps[2]).toBe(set.maps[1]);
  });

  it('names the converted files, or drops a finish whose texture was lost', () => {
    const { sets } = finishesOf([sail(40)], new Map());
    const files = new Map([['res:/SailsDetailMap.dds', 'sail']]);
    expect(finishesEntry({ sets, runs: [[1, 2]] }, files)).toEqual({
      sets: [{ sail: [40, 1.5], maps: ['sail'] }],
      runs: [[1, 2]],
    });
    expect(finishesEntry({ sets, runs: [] }, new Map()).sets).toEqual([null]);
  });
});
