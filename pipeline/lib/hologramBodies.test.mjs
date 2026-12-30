import { describe, expect, it } from 'vitest';
import { splitPaint, splitTables } from './hologramBodies.mjs';

it("moves a body's rows out of the tables every ship reads", () => {
  const { main, bodies } = splitTables({
    build: 7,
    hulls: { csc1_t3: ['a'], csc1_t3_2213: ['b'], csc1_t3_s1v1: ['c'] },
    planeTints: { csc1_t3_2213__caldaribase: [[1]] },
    paints: 'index.1',
    noise: { dust: 'd' },
  });
  expect(main).toEqual({
    build: 7,
    hulls: { csc1_t3: ['a'], csc1_t3_s1v1: ['c'] },
    planeTints: {},
    paints: 'index.1',
    noise: { dust: 'd' },
  });
  expect(bodies).toEqual({
    csc1_t3_2213: {
      hulls: { csc1_t3_2213: ['b'] },
      planeTints: { csc1_t3_2213__caldaribase: [[1]] },
    },
  });
});

describe('splitPaint', () => {
  it('leaves a SKIN of other ships as it is', () => {
    const written = { faction: 'x', parts: { cc1_t1__caldaribase: ['a'] }, normals: { a: 'n' } };
    expect(splitPaint(written)).toEqual({ paint: written, worn: {} });
  });

  it('gives each body its own parts, maps, look and pattern place', () => {
    const { paint, worn } = splitPaint({
      faction: 'x',
      parts: { csc1_t3__c: ['a'], csc1_t3_1111__c: ['a', 'b'], csc1_t3_2111__c: ['c'] },
      normals: { a: 'na', b: 'nb', c: 'nc' },
      surfaces: { b: 'sb' },
      looks: { csc1_t3_1111__c: { decals: null } },
      pattern: { layers: [1], hulls: { csc1_t3: [1], csc1_t3_1111: [2] }, hullMaterials: { csc1_t3_1111: [3] } },
    });
    expect(paint).toEqual({
      faction: 'x',
      parts: { csc1_t3__c: ['a'] },
      normals: { a: 'na' },
      pattern: { layers: [1], hulls: { csc1_t3: [1] } },
    });
    expect(worn).toEqual({
      csc1_t3_1111: {
        parts: { csc1_t3_1111__c: ['a', 'b'] },
        normals: { a: 'na', b: 'nb' },
        surfaces: { b: 'sb' },
        looks: { csc1_t3_1111__c: { decals: null } },
        hulls: { csc1_t3_1111: [2] },
        hullMaterials: { csc1_t3_1111: [3] },
      },
      csc1_t3_2111: { parts: { csc1_t3_2111__c: ['c'] }, normals: { c: 'nc' } },
    });
  });
});
