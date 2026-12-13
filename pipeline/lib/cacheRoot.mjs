import { homedir } from 'node:os';
import { join } from 'node:path';

export const CACHE_ROOT = join(
  process.env.XDG_CACHE_HOME || join(homedir(), '.cache'),
  'eve-ship-hologram'
);
