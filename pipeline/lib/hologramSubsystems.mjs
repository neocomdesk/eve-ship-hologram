import { turretMounts } from './hologramTurrets.mjs';

export const SUBSYSTEM_HULL = /^[a-z]+\d+_t3_s\d+v\d+$/;
const SUBSYSTEM_CATEGORY = 32;

export function subsystemHulls({ types, groups, graphics }) {
  const found = new Map();
  for (const [id, { groupID, graphicID, published }] of types) {
    const hull = graphics.get(graphicID ?? 0)?.sofHullName;
    if (!published || groups.get(groupID)?.categoryID !== SUBSYSTEM_CATEGORY) continue;
    if (typeof hull === 'string' && SUBSYSTEM_HULL.test(hull)) found.set(id, hull);
  }
  return found;
}

export function subsystemEntry(hull) {
  const set = (hull?.locatorSets ?? []).find((each) => each?.name === 'next_subsystem');
  const position = set?.locators?.[0]?.position;
  const next =
    Array.isArray(position) && position.length === 3 && position.every(Number.isFinite)
      ? position
      : null;
  return { next, mounts: turretMounts(hull?.locatorTurrets) ?? {} };
}
