import { readBannerSets } from '../blackLights.mjs';
import { turretMounts } from './hologramTurrets.mjs';

export const SUBSYSTEM_HULL = /^[a-z]+\d+_t3_s\d+v\d+$/;
const SUBSYSTEM_CATEGORY = 32;
const BODY = /^([a-z]+\d+_t3)_(\d)(\d)(\d)(\d)$/;
const SLOTS = [1, 2, 3, 4];
const FRAME_REACH = 1.5;
const ITEMS = {
  spriteSets: 'items',
  spriteLineSets: 'items',
  spotlightSets: 'items',
  planeSets: 'items',
  hazeSets: 'items',
  lightSets: 'items',
  decalSets: 'items',
  bannerSets: 'banners',
  locatorSets: 'locators',
};
const AREAS = [
  'opaqueAreas',
  'decalAreas',
  'transparentAreas',
  'additiveAreas',
  'distortionAreas',
];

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

export const joinedBanners = (hulls) => readBannerSets(joinedHull(hulls));

const variantOf = (hullName) => /_s(\d)v(\d)$/.exec(hullName)?.slice(1).map(Number) ?? [];

export const isBody = (name) => BODY.test(name);

export const shipOfBody = (name) => BODY.exec(name)?.[1] ?? null;

export function bodyParts(name) {
  const [, ship, ...variants] = BODY.exec(name) ?? [];
  return ship ? variants.map((variant, i) => `${ship}_s${SLOTS[i]}v${variant}`) : null;
}

export function bodiesOf(ship, subsystems) {
  const variants = SLOTS.map((slot) => [
    ...new Set(
      subsystems
        .filter((name) => name.startsWith(`${ship}_s${slot}v`))
        .map((name) => variantOf(name)[1])
    ),
  ]);
  return variants
    .reduce((names, own) => names.flatMap((name) => own.sort().map((variant) => name + variant)), [
      `${ship}_`,
    ])
    .filter(isBody);
}

export function bodyGeometry(hulls, hullNames) {
  const variants = hullNames.map((name) => variantOf(name)[1]).join('');
  const part = hullNames[0].split('_').at(-1);
  return hulls[0].geometryResFilePath
    .toLowerCase()
    .replace(`${part}.gr2`, `${variants}.gr2`)
    .replace(`${part}/`, 'all/');
}

const plus = (position, offset) => position.map((value, axis) => value + offset[axis]);

function moved(item, offset) {
  if (!item || typeof item !== 'object') return item;
  if (Array.isArray(item.transform))
    return {
      ...item,
      transform: item.transform.map((value, i) =>
        i >= 12 && i < 15 ? value + offset[i - 12] : value
      ),
    };
  return { ...item, position: plus(item.position ?? [0, 0, 0], offset) };
}

function around(a, b) {
  if (!a) return b;
  const between = b.slice(0, 3).map((value, axis) => value - a[axis]);
  const distance = Math.hypot(...between);
  if (distance + b[3] <= a[3]) return a;
  if (distance + a[3] <= b[3]) return b;
  const radius = (distance + a[3] + b[3]) / 2;
  const along = (radius - a[3]) / distance;
  return [...a.slice(0, 3).map((value, axis) => value + between[axis] * along), radius];
}

function sharedLocators(sets) {
  const byName = new Map();
  for (const set of sets) {
    if (set.name === 'next_subsystem') continue;
    const known = byName.get(set.name);
    byName.set(
      set.name,
      known ? { ...known, locators: [...(known.locators ?? []), ...(set.locators ?? [])] } : set
    );
  }
  return [...byName.values()];
}

export function joinedHull(hulls) {
  const lists = Object.fromEntries(
    [...Object.keys(ITEMS), ...AREAS, 'banners', 'locatorTurrets'].map((key) => [key, []])
  );
  const engines = [];
  let offset = [0, 0, 0];
  let firstArea = 0;
  let sphere = null;
  for (const hull of hulls) {
    for (const [key, items] of Object.entries(ITEMS))
      for (const set of (hull[key] ?? []).filter(Boolean))
        lists[key].push({ ...set, [items]: (set[items] ?? []).map((item) => moved(item, offset)) });
    for (const key of ['banners', 'locatorTurrets'])
      lists[key].push(...(hull[key] ?? []).filter(Boolean).map((item) => moved(item, offset)));
    engines.push(...(hull.booster?.items ?? []).filter(Boolean).map((item) => moved(item, offset)));
    let areas = 0;
    for (const key of AREAS)
      for (const area of hull[key] ?? []) {
        lists[key].push({ ...area, index: (area.index ?? 0) + firstArea });
        areas += 1;
      }
    firstArea += areas;
    if (hull.boundingSphere)
      sphere = around(sphere, [
        ...plus(hull.boundingSphere.slice(0, 3), offset),
        hull.boundingSphere[3],
      ]);
    offset = plus(offset, nextOf(hull) ?? [0, 0, 0]);
  }
  const booster = hulls.find((hull) => hull.booster)?.booster;
  return {
    ...hulls[0],
    ...lists,
    locatorSets: sharedLocators(lists.locatorSets),
    ...(sphere ? { boundingSphere: sphere } : {}),
    ...(booster ? { booster: { ...booster, items: engines } } : {}),
  };
}

export function boxFrame(positions) {
  const least = [Infinity, Infinity, Infinity];
  const most = [-Infinity, -Infinity, -Infinity];
  for (const position of positions)
    for (let axis = 0; axis < 3; axis++) {
      least[axis] = Math.min(least[axis], position[axis]);
      most[axis] = Math.max(most[axis], position[axis]);
    }
  const half = least.map((value, axis) => (most[axis] - value) / 2);
  return {
    centre: least.map((value, axis) => value + half[axis]),
    size: (half.reduce((sum, value) => sum + value) / 3) * FRAME_REACH,
  };
}
