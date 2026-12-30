import { EFFECT_VERTEX_CAP, haloRows, turnedRows } from './hologramEffects.mjs';
import { EVERY_LIGHT_CAP, spotLightEntry } from './hologramPointLights.mjs';
import { smartLightEntry } from './hologramSmartLights.mjs';

const ROUND = { aim: [0, 0, 1], spread: [0, 0] };

export function riderEntry(
  { flares = [], layers = [], lamps = [], halos = [], turned = [] },
  meshes,
  files,
  centre,
  size,
  room = EFFECT_VERTEX_CAP
) {
  const drawn = smartLightEntry({ flares, beams: layers }, meshes, files, centre, size, room);
  const aimed = lamps.map((lamp) => ({
    ...lamp,
    aim: lamp.aim ?? ROUND.aim,
    spread: lamp.spread ?? ROUND.spread,
  }));
  const lit = spotLightEntry(aimed, centre, size);
  const every = lit.dropped > 0 ? spotLightEntry(aimed, centre, size, EVERY_LIGHT_CAP) : null;
  return {
    ...drawn,
    dimmed: every?.dropped ?? 0,
    entry: {
      ...drawn.entry,
      lamps: lit.entry,
      ...(lit.inners ? { lampInners: lit.inners } : {}),
      ...(lit.cones ? { lampCones: lit.cones } : {}),
      ...(every ? { moreLamps: every.entry } : {}),
      ...(every?.inners ? { moreLampInners: every.inners } : {}),
      ...(every?.cones ? { moreLampCones: every.cones } : {}),
      ...(halos.length > 0 ? { halos: haloRows(halos, centre, size) } : {}),
      ...(turned.length > 0 ? { turned: turnedRows(turned, centre, size) } : {}),
    },
  };
}

export function gatherRiders({ effects = {}, smart = {}, lamps = {}, frames }) {
  const picked = {};
  const pick = (key) => {
    const { centre, size } = frames[key.split('__')[0]];
    return (picked[key] ??= {
      centre,
      size,
      layers: [],
      flares: [],
      lamps: [],
      halos: [],
      turned: [],
    });
  };
  for (const [key, found] of Object.entries(effects)) {
    pick(key).layers.push(...found.layers);
    pick(key).flares.push(...found.flares);
    pick(key).halos.push(...(found.halos ?? []));
    pick(key).turned.push(...(found.turned ?? []));
  }
  for (const [hull, factions] of Object.entries(smart))
    for (const [faction, found] of Object.entries(factions)) {
      const into = pick(`${hull}__${faction}`);
      into.layers.push(...found.beams);
      into.flares.push(...found.flares);
      into.lamps.push(...found.lamps);
    }
  for (const [hull, factions] of Object.entries(lamps))
    for (const [faction, found] of Object.entries(factions))
      pick(`${hull}__${faction}`).lamps.push(...found);
  return picked;
}

export function riderEntries(picked, meshes, files, carriedBy) {
  const riders = {};
  const problems = [];
  for (const [key, pick] of Object.entries(picked)) {
    const [hull] = key.split('__');
    const room = EFFECT_VERTEX_CAP - carriedBy(key);
    const { entry, lost, dropped, crowded, dimmed } = riderEntry(
      pick,
      meshes,
      files,
      pick.centre,
      pick.size,
      room
    );
    if (lost > 0)
      problems.push(`${hull}: ${lost} layers on a moving part lack a mesh or a texture`);
    if (dropped + crowded + dimmed > 0)
      problems.push(
        `${hull}: ${dropped + crowded + dimmed} lights and effects on a moving part past the most a hull may carry`
      );
    const drawn = [entry.layers, entry.flares, entry.lamps, entry.halos ?? [], entry.turned ?? []];
    if (drawn.some((list) => list.length > 0)) riders[key] = entry;
  }
  return { riders, problems };
}
