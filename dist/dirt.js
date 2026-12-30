import { clamp } from "./math.js";
export const DIRT = { cleanest: -2, usual: 0, dirtiest: 0.7 };
export const dirtLevel = (level) => level === null || Number.isNaN(level) ? DIRT.usual : clamp(level, DIRT.cleanest, DIRT.dirtiest);
