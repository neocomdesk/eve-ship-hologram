import { pickGlows } from './hologramGlows.mjs';
import { drawnSets, pickPlanes, planeTints } from './hologramPlanes.mjs';
import {
  lightBones,
  lightTones,
  OWN_GROUPS,
  pickCones,
  pickLights,
  runLengths,
} from './hologramSkins.mjs';

export function otherLampBones(sets) {
  const groups = new Set(sets.map((set) => set.visibilityGroup ?? 'primary'));
  const others = [...groups].filter((group) => !OWN_GROUPS.includes(group));
  const bones = others.flatMap((group) => lightBones(sets, [group]));
  return [...new Set(bones)].filter((bone) => bone !== null);
}

export function splitLampRuns(entry, bones, own) {
  if (!entry?.lights) return { entry, parts: {} };
  const numbers = [];
  for (let i = 0; i < entry.lights.length; i += 2)
    for (let n = 0; n < entry.lights[i + 1]; n++) numbers.push(entry.lights[i]);
  const parts = {};
  bones.forEach((bone, i) => {
    if (bone !== null && numbers[i] > 0) parts[bone] = numbers[i];
  });
  const kept = numbers.slice(0, own);
  const { lights: _all, ...rest } = entry;
  return {
    entry: kept.some((part) => part > 0) ? { ...entry, lights: runLengths(kept) } : rest,
    parts,
  };
}

function pickShown(hull, groups) {
  const { lamps, lampParts, spots, planes, decals, centre, size, seenFrom, sof6, states, parts } =
    hull;
  const rides = lightBones(lamps, groups).map((bone) => lampParts[bone] ?? 0);
  const tones = lightTones(lamps, sof6, groups);
  const { sets, tints } = pickPlanes(planes, centre, size, sof6, states, parts, groups);
  const glows = pickGlows(decals, centre, size, groups);
  return {
    lamps: {
      rows: pickLights(lamps, centre, size, seenFrom, groups),
      ...(tones ? { tones } : {}),
      ...(rides.some((part) => part > 0) ? { parts: runLengths(rides) } : {}),
    },
    cones: sof6 && !groups.includes('primary') ? [] : pickCones(spots, centre, size),
    planes: { sets, tints },
    glows: { sets: glows.sets, tints: glows.tints },
  };
}

export function pickLookLights(hull, groups) {
  const [own, worn] = [pickShown(hull, OWN_GROUPS), pickShown(hull, groups)];
  const changed = Object.entries(worn).filter(
    ([kind, picked]) => JSON.stringify(picked) !== JSON.stringify(own[kind])
  );
  return changed.length > 0 ? Object.fromEntries(changed) : null;
}

export function lookLightsEntry({ lamps, cones, planes, glows }, files, colors, factionPlanes) {
  const painted = ({ sets, tints }, groups) => ({
    sets: drawnSets(sets, files),
    tints: planeTints(tints, colors, groups),
  });
  return {
    ...(lamps ? { lamps } : {}),
    ...(cones ? { cones } : {}),
    ...(planes ? { planes: painted(planes, factionPlanes) } : {}),
    ...(glows ? { glows: painted(glows, {}) } : {}),
  };
}
