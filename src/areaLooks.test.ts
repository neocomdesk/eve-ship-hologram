import { describe, expect, it } from 'vitest';
import { PLAIN_LOOK, readAreaLooks } from './areaLooks.ts';

describe('readAreaLooks', () => {
  it('puts the plain look first and fills in what a look leaves out', () => {
    const heat = Array.from({ length: 12 }, (_, i) => i);
    expect(
      readAreaLooks({ runs: [[0, 1]], looks: [{ cut: true, paint: 0 }, { heat, tone: 1 }] })
    ).toEqual({
      runs: [[0, 1]],
      looks: [
        PLAIN_LOOK,
        { cut: true, paint: 0, heat: null, tone: 0 },
        { cut: false, paint: 1, heat, tone: 1 },
      ],
    });
  });

  it('reads nothing from a build without looks', () => {
    expect(readAreaLooks(undefined)).toBeNull();
    expect(readAreaLooks({ runs: [] })).toBeNull();
  });

  it('drops heat data of the wrong length', () => {
    expect(readAreaLooks({ runs: [], looks: [{ heat: [1, 2] }] })?.looks[1]).toEqual(PLAIN_LOOK);
  });
});
