import { describe, expect, it } from 'vitest';
import { createCloak, keyAt, readCloak, veilAt, type CloakLook } from './cloak.ts';

const row = [1, 1, 1, 1];
const stored = () => ({
  length: 6,
  hidden: [[0, 0], [4.9, 1.13]],
  lit: [[0, 1], [6, 0]],
  bent: [[0, 0.1], [5, -0.1], [60, 0.1]],
  noise: 'noise',
  crossings: [{ color: row, noise: row, map: 'gradient' }],
  shimmers: [{ color: row, noise: row, transform: row, scroll: row, map: 'white' }],
  bend: { factors: row, cells: row, map: 'hexes' },
});
const STARTS = [0, 0, 1, 10, 0, 0, 5, 3, 0, 0];
const look = () => readCloak(stored(), STARTS)! as CloakLook<unknown>;

describe('readCloak', () => {
  it('takes a whole look, and nothing with a part missing', () => {
    expect(look()).toMatchObject({ length: 6, starts: STARTS });
    expect(readCloak(stored(), undefined)).toBeNull();
    expect(readCloak(null, STARTS)).toBeNull();
    expect(readCloak({ ...stored(), hidden: [] }, STARTS)).toBeNull();
    expect(readCloak({ ...stored(), bend: undefined }, STARTS)).toBeNull();
    expect(readCloak({ ...stored(), shimmers: [{ color: row }] }, STARTS)).toBeNull();
  });
});

describe('veilAt', () => {
  it('hides the ship outwards from one spot until its whole sphere is gone', () => {
    expect(veilAt(look(), 0, 0)).toMatchObject({ hidden: 0, lit: 1, reach: 0, centre: [0, 0, 6] });
    const gone = veilAt(look(), 6, 0);
    expect(gone.hidden).toBeCloseTo(1.13);
    expect(gone.lit).toBe(0);
    expect(gone.reach).toBeGreaterThan(5 + 10);
    expect(veilAt(look(), 0, 0.99).centre).toEqual([3, 0, 1]);
  });

  it('starts at the middle of a hull that names no spot', () => {
    const bare = readCloak(stored(), [1, 2, 3, 10])!;
    expect(veilAt(bare, 2, 0.5).centre).toEqual([1, 2, 3]);
  });

  it('plays the bend again after its last key', () => {
    expect(veilAt(look(), 60, 0).bent).toBeCloseTo(0.1);
    expect(keyAt([[0, 0], [2, 4]], 1)).toBe(2);
  });
});

describe('createCloak', () => {
  it('hides in six seconds and comes back in six', () => {
    const cloak = createCloak(() => 0);
    const worn = look();
    cloak.want(worn, true);
    expect(cloak.moving).toBe(true);
    cloak.advance(30, true);
    expect(cloak.veil().lit).toBe(0);
    expect(cloak.moving).toBe(false);
    cloak.want(null, true);
    cloak.advance(3, true);
    expect(cloak.veil().lit).toBeCloseTo(0.5);
    cloak.advance(3, true);
    expect(cloak.look).toBeNull();
    expect(cloak.veil().hidden).toBe(0);
  });

  it('turns back without a jump', () => {
    const cloak = createCloak(() => 0);
    const worn = look();
    cloak.want(worn, true);
    cloak.advance(2, true);
    cloak.want(null, true);
    cloak.advance(1, true);
    cloak.want(worn, true);
    expect(cloak.time).toBe(1);
  });

  it('is hidden or back at once without animation', () => {
    const cloak = createCloak(() => 0);
    cloak.want(look(), false);
    expect(cloak.veil().hidden).toBeCloseTo(1.13);
    cloak.want(null, false);
    expect(cloak.look).toBeNull();
  });
});
