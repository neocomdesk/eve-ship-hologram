import { describe, expect, it } from 'vitest';
import { areaLook, lookIndexes } from './hologramLooks.mjs';

const heat = (slot, value) => ({ name: `Mtl${slot}HeatGlowData`, value });

describe('areaLook', () => {
  it('cuts a decal area out and takes how much of its paint mask paints', () => {
    const area = { parameters: [{ name: 'GeneralData', value: [0, 1, 0, 0] }] };
    expect(areaLook(area, true)).toEqual({ cut: true, paint: 0 });
    expect(areaLook({ parameters: [{ name: 'GeneralData' }] }, true)).toEqual({
      cut: true,
      paint: 0,
    });
    expect(areaLook({}, true)).toEqual({ cut: true });
  });

  it('keeps the scroll, tiling and distortion of a heat area and its race heat colour', () => {
    const area = {
      shader: 'quad/quadheatv5.fx',
      areaType: 3,
      parameters: [heat(1, [1, 0.5, 4, 0.002]), heat(2)],
    };
    expect(areaLook(area)).toEqual({
      heat: [0.5, 4, 0.002, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      tone: 1,
    });
    expect(areaLook({ shader: 'quad/quadheatv5.fx' }).tone).toBe(0);
    expect(areaLook({ shader: 'quad/quadheatv5.fx', areaType: 4 }).tone).toBe(2);
  });

  it('cuts the painted pixels out of a sail area', () => {
    expect(areaLook({ shader: 'quad/quadsailsv5.fx' })).toEqual({ cut: true });
  });

  it('leaves a plain area alone', () => {
    expect(areaLook({ shader: 'quad/quadv5.fx' })).toBeNull();
    expect(areaLook({ shader: 'quad/quadheatdetailv5.fx' })).toBeNull();
  });
});

describe('lookIndexes', () => {
  it('numbers each distinct look from 1, with 0 for a plain area', () => {
    const cut = { cut: true };
    expect(lookIndexes([null, cut, { cut: true }, { cut: true, paint: 0 }])).toEqual({
      places: [0, 1, 1, 2],
      looks: [cut, { cut: true, paint: 0 }],
    });
  });
});
