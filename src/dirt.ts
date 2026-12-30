import { clamp } from './math.ts';

export const DIRT = { cleanest: -2, usual: 0, dirtiest: 0.7 } as const;

export const dirtLevel = (level: number | null) =>
  level === null || Number.isNaN(level) ? DIRT.usual : clamp(level, DIRT.cleanest, DIRT.dirtiest);
