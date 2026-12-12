import { describe, expect, it } from 'vitest';
import { jobCount } from './jobCount.mjs';

const GIB = 2 ** 30;

describe('jobCount', () => {
  it('runs one job per core when there is memory for all of them', () => {
    expect(jobCount(64 * GIB, 16)).toBe(16);
  });

  it('runs one job per free GiB on a machine short of memory', () => {
    expect(jobCount(8.9 * GIB, 16)).toBe(8);
  });

  it('always runs one job', () => {
    expect(jobCount(0.2 * GIB, 16)).toBe(1);
  });
});
