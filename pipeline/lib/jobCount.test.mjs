import { describe, expect, it } from 'vitest';
import { jobCount, usableMemory } from './jobCount.mjs';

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

describe('usableMemory', () => {
  it('goes by the installed memory on a Mac and by the available memory elsewhere', () => {
    expect(usableMemory('darwin', 32 * GIB, GIB)).toBe(16 * GIB);
    expect(usableMemory('linux', 32 * GIB, GIB)).toBe(GIB);
  });
});
