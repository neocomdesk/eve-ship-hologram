import { planeTints, tintSlots } from './hologramPlanes.mjs';
import { rides } from './hologramPointLights.mjs';
import { OWN_GROUPS, round4, round5, shownIn } from './hologramSkins.mjs';

const HALF_SPHERICAL = 1;

const partOf = (item, set, boneParts) => (set.skinned ? (boneParts?.[item.boneIndex] ?? 0) : 0);

export function pickHaze(sets, centre, size, sof6, boneStates, boneParts, groups = OWN_GROUPS) {
  const isShown = shownIn(groups);
  const { tints, slot } = tintSlots();
  const items = [];
  let unreadable = 0;
  let halfSpherical = 0;
  for (const set of sets) {
    if (set.unreadable) {
      unreadable++;
      continue;
    }
    if (!isShown(set) || (set.skinned && !boneStates)) continue;
    if (set.hazeType === HALF_SPHERICAL) {
      halfSpherical++;
      continue;
    }
    for (const item of (set.items ?? []).filter(Boolean)) {
      if (item.unreadable) {
        unreadable++;
        continue;
      }
      const brightness = item.hazeBrightness ?? 1;
      const scaling = item.scaling ?? [1, 1, 1];
      const part = partOf(item, set, boneParts);
      if (!brightness || !scaling.every(Boolean)) continue;
      if (part === 0 && set.skinned && rides(item.boneIndex, boneStates)) continue;
      items.push([
        ...(item.position ?? [0, 0, 0]).map((value, axis) => round4((value - centre[axis]) / size)),
        ...(item.rotation ?? [0, 0, 0, 1]).map(round5),
        ...scaling.map((value) => round5(value / size)),
        round4(item.hazeFalloff ?? 6),
        round4(item.sourceSize ?? 0.2),
        round4(item.sourceBrightness ?? 2),
        item.boosterGainInfluence ? 1 : 0,
        slot({
          type: item.colorType ?? 0,
          intensity: round4(brightness),
          saturation: sof6 ? round4(item.saturation ?? 1) : 1,
        }),
        part,
      ]);
    }
  }
  return { items, tints, unreadable, halfSpherical };
}

export function hazeEntries(picks, types, factionColors) {
  const haze = {};
  const tints = {};
  const problems = [];
  for (const [hull, { items }] of Object.entries(picks)) haze[hull] = items;
  for (const [hull, faction] of types) {
    const key = `${hull}__${faction}`;
    if (!haze[hull] || tints[key]) continue;
    const colors = factionColors[faction];
    if (!colors) problems.push(`${key}: the faction has no colours, so its haze is not seen`);
    tints[key] = planeTints(picks[hull].tints, colors ?? {}, {});
  }
  return { haze, tints, problems };
}
