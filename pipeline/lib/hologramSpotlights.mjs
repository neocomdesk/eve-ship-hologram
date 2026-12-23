import { BlackReader } from './hologramBlack.mjs';
import { COLOR_TYPE_NAMES, inPrimaryGroup, OWN_GROUPS, round4, shownIn } from './hologramSkins.mjs';

export const MAX_SPOTLIGHTS = 512;
const MAX_CONES = 8;
const HULL_COLOR_TYPE = 12;
const FACTION_SPOTLIGHT_CLASS = 'EveSOFDataFactionSpotlightSet';
const FACTION_SPOTLIGHT_MEMBERS = {
  groupIndex: 'uint',
  name: 'string',
  coneColor: 4,
  spriteColor: 4,
  flareColor: 4,
};
const BLACK = [0, 0, 0];

export function parseFactionSpotlights(bytes) {
  const reader = new BlackReader(bytes, {
    membersOf: (name) => (name === FACTION_SPOTLIGHT_CLASS ? FACTION_SPOTLIGHT_MEMBERS : undefined),
    strict: true,
  });
  const classId = reader.strings.indexOf(FACTION_SPOTLIGHT_CLASS);
  const groups = {};
  if (classId < 0) return groups;
  for (let at = reader.offset; at + 10 <= bytes.length; at++) {
    if (bytes.readUInt32LE(at) === 0 || bytes.readUInt16LE(at + 8) !== classId) continue;
    try {
      reader.offset = at;
      reader.seen.clear();
      const set = reader.object();
      const rgb = (color) => (color ?? BLACK).slice(0, 3).map(round4);
      groups[set.groupIndex ?? -1] = {
        cone: rgb(set.coneColor),
        sprite: rgb(set.spriteColor),
        flare: rgb(set.flareColor),
      };
      at = reader.offset - 1;
    } catch {
      continue;
    }
  }
  delete groups[-1];
  return groups;
}

function hsvToRgb(hue, saturation, value) {
  const s = saturation === 0 ? 1e-9 : saturation;
  const sector = hue / 60;
  const index = Math.floor(sector);
  const fraction = sector - index;
  const p = value * (1 - s);
  const q = value * (1 - s * fraction);
  const t = value * (1 - s * (1 - fraction));
  return (
    [
      [value, t, p],
      [q, value, p],
      [p, value, t],
      [p, q, value],
      [t, p, value],
    ][index] ?? [value, p, q]
  );
}

export function modifyColor(color, saturation, brightness) {
  const divisor = Math.max(...color, 1);
  const [r, g, b] = color.map((value) => value / divisor);
  const top = Math.max(r, g, b);
  const delta = top - Math.min(r, g, b);
  let hue = 0;
  let hsvSaturation = 0;
  if (delta !== 0) {
    hsvSaturation = top !== 0 ? delta / top : 0;
    if (r === top) hue = (g - b) / delta;
    else if (g === top) hue = 2 + (b - r) / delta;
    else hue = 4 + (r - g) / delta;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return hsvToRgb(hue, hsvSaturation * saturation, top * brightness);
}

const times = (color, amount) => color.map((value) => value * amount);

function itemColors(item, sof6, colors, factionSpots) {
  const cone = item.coneIntensity?.[0] ?? 0;
  const flare = item.flareIntensity?.[0] ?? 0;
  const sprite = item.spriteIntensity?.[0] ?? 0;
  if (!sof6) {
    const faction = factionSpots[item.groupIndex ?? -1];
    if (!faction) return null;
    return [times(faction.cone, cone), times(faction.flare, flare), times(faction.sprite, sprite)];
  }
  const light = colors[COLOR_TYPE_NAMES[item.colorType ?? HULL_COLOR_TYPE]] ?? BLACK;
  const saturation = item.saturation?.[0] ?? 1;
  return [
    times(modifyColor(light, saturation * 0.75, 0.5), cone),
    times(modifyColor(light, saturation, 1), flare),
    times(modifyColor(light, saturation * 0.9, 0.75), sprite),
  ];
}

export function pickSpotlights({
  sets,
  sof6,
  colors,
  factionSpots = {},
  centre,
  size,
  groups = OWN_GROUPS,
}) {
  const coneSet = sets.find(inPrimaryGroup);
  let left = MAX_SPOTLIGHTS;
  return sets
    .filter((set) => !sof6 || shownIn(groups)(set))
    .map((set) => {
      const placed = (set.items ?? []).filter((item) => item?.transform?.length === 16);
      const items = placed.flatMap((item, i) => {
        const lit = itemColors(item, sof6, colors, factionSpots);
        if (!lit || left === 0) return [];
        left -= 1;
        const m = item.transform;
        return [
          [
            ...[0, 1, 2, 4, 5, 6, 8, 9, 10].map((at) => round4(m[at] / size)),
            ...[12, 13, 14].map((at, axis) => round4((m[at] - centre[axis]) / size)),
            ...(item.spriteScale ?? [1, 1, 1]).map((value) => round4(value / size)),
            ...lit.flat().map(round4),
            set === coneSet && i < MAX_CONES ? i : -1,
          ],
        ];
      });
      return {
        cone: set.coneTextureResPath ?? null,
        glow: set.glowTextureResPath ?? null,
        zOffset: round4(set.zOffset?.[0] ?? 0),
        items,
      };
    })
    .filter((set) => set.items.length > 0);
}

export function spotlightTextures(picks) {
  return [...new Set(picks.flatMap((sets) => sets.flatMap((set) => [set.cone, set.glow])))].filter(
    Boolean
  );
}
