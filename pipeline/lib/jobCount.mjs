import { availableParallelism } from 'node:os';

// a hull or a texture held in memory takes up to about this much while it is worked on
const MEMORY_PER_JOB = 2 ** 30;

export const jobCount = (memory = process.availableMemory(), cores = availableParallelism()) =>
  Math.max(1, Math.min(cores, Math.floor(memory / MEMORY_PER_JOB)));
