import { availableParallelism, totalmem } from 'node:os';

const MEMORY_PER_JOB = 2 ** 30;

// macOS reports only unused pages as available, not the cache it would give up
export const usableMemory = (platform, total, available) =>
  platform === 'darwin' ? total / 2 : available;

export const jobCount = (
  memory = usableMemory(process.platform, totalmem(), process.availableMemory()),
  cores = availableParallelism()
) => Math.max(1, Math.min(cores, Math.floor(memory / MEMORY_PER_JOB)));
