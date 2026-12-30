import { pickGlows } from './hologramGlows.mjs';
import { pickHaze } from './hologramHaze.mjs';
import { drawnSets, pickPlanes, planeTints } from './hologramPlanes.mjs';
import {
  lightBones,
  lightSizes,
  lightTones,
  OWN_GROUPS,
  pickCones,
  pickLights,
  runLengths,
  shownIn,
} from './hologramSkins.mjs';

export function otherLampBones(sets) {
  const isOwn = shownIn(OWN_GROUPS);
  const others = sets.filter((set) => !isOwn(set)).map((set) => set.visibilityGroup);
  const bones = [...new Set(others)].flatMap((group) => lightBones(sets, [group]));
  return [...new Set(bones)].filter((bone) => bone !== null);
}

function pickShown(hull, groups) {
  const { lamps, lampParts, spots, planes, decals, centre, size, seenFrom, sof6, states, parts } =
    hull;
  const haze = pickHaze(hull.haze ?? [], centre, size, sof6, states, parts, groups);
  const rides = lightBones(lamps, groups).map((bone) => lampParts[bone] ?? 0);
  const tones = lightTones(lamps, sof6, groups);
  const { sets, tints } = pickPlanes(planes, centre, size, sof6, states, parts, groups);
  const glows = pickGlows(decals, centre, size, groups);
  return {
    lamps: {
      rows: pickLights(lamps, centre, size, seenFrom, groups),
      sizes: lightSizes(lamps, size, groups),
      ...(tones ? { tones } : {}),
      ...(rides.some((part) => part > 0) ? { parts: runLengths(rides) } : {}),
    },
    cones: sof6 && !groups.includes('primary') ? [] : pickCones(spots, centre, size),
    planes: { sets, tints },
    glows: { sets: glows.sets, tints: glows.tints },
    haze: { items: haze.items, tints: haze.tints },
  };
}

export function pickLookLights(hull, groups) {
  const [own, worn] = [pickShown(hull, OWN_GROUPS), pickShown(hull, groups)];
  const changed = Object.entries(worn).filter(
    ([kind, picked]) => JSON.stringify(picked) !== JSON.stringify(own[kind])
  );
  if (changed.length === 0) return null;
  const { dropped } = pickGlows(hull.decals, hull.centre, hull.size, groups);
  return {
    ...Object.fromEntries(changed),
    ...(dropped > 0 ? { glowsDropped: dropped } : {}),
  };
}

export function lookLightsProblems({ planes, glows, glowsDropped = 0 }, files) {
  const lacking = Object.entries({ plane: planes, 'glow decal': glows })
    .filter(([, kind]) => kind && drawnSets(kind.sets, files).length < kind.sets.length)
    .map(([kind]) => `a ${kind} set lacks a texture, so it is not drawn`);
  return glowsDropped > 0
    ? [...lacking, `${glowsDropped} glow decals are over the limits, so are not drawn`]
    : lacking;
}

export function lookLightsEntry(picked, files, colors, factionPlanes) {
  const { lamps, cones, planes, glows, haze } = picked;
  const painted = ({ sets, tints }, groups) => ({
    sets: drawnSets(sets, files),
    tints: planeTints(tints, colors, groups),
  });
  return {
    ...(lamps ? { lamps } : {}),
    ...(cones ? { cones } : {}),
    ...(planes ? { planes: painted(planes, factionPlanes) } : {}),
    ...(glows ? { glows: painted(glows, {}) } : {}),
    ...(haze
      ? {
          haze: {
            items: haze.items,
            tints: planeTints(haze.tints, colors, {}),
          },
        }
      : {}),
  };
}
