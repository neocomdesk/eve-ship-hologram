import { readBannerSets } from '../blackLights.mjs';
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

function nextOf(hull) {
  const set = (hull?.locatorSets ?? []).find((each) => each?.name === 'next_subsystem');
  const position = set?.locators?.[0]?.position;
  return Array.isArray(position) && position.length === 3 && position.every(Number.isFinite)
    ? position
    : null;
}

export const subsystemEntry = (hull) => ({
  next: nextOf(hull),
  mounts: turretMounts(hull?.locatorTurrets) ?? {},
});

export function drawnSubsystems(hullName, areas) {
  const names = areas
    .flatMap(({ textures }) => textures ?? [])
    .flatMap(({ resFilePath }) => (resFilePath ?? '').toLowerCase().split('/'));
  return [...new Set(names)]
    .filter((name) => SUBSYSTEM_HULL.test(name) && name.startsWith(`${hullName}_s`))
    .sort();
}

export function joinedBanners(hulls) {
  let offset = [0, 0, 0];
  const moved = (position = [0, 0, 0]) => position.map((value, axis) => value + offset[axis]);
  return hulls.flatMap((hull) => {
    const sets = readBannerSets(hull).map((set) => ({
      ...set,
      items: set.items.map((item) => ({ ...item, position: moved(item.position) })),
    }));
    offset = moved(nextOf(hull) ?? undefined);
    return sets;
  });
}
