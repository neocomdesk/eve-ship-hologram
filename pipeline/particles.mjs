import { PARTICLE_CLASSES, parseEffectParts } from './lib/hologramEffectFile.mjs';
import { IN_SIEGE, restActions } from './lib/hologramEffects.mjs';
import {
  eventEmitters,
  EVENTS,
  firedEmitters,
  standingEmitters,
  revealedEmitters,
} from './lib/hologramPropagators.mjs';
import { PARTICLE_SYSTEM, surveyEffect, warpPlays } from './lib/hologramParticles.mjs';

const black = (path) => path.replace(/\.red$/i, '.black');

export function createParticleReader(open, exists) {
  const controllers = new Map();
  const controllerPlays = (path) => {
    if (!controllers.has(path))
      controllers.set(
        path,
        (async () => {
          if (!exists(black(path)))
            return {
              rest: [],
              siege: [],
              warp: [],
              problem: `${path} is not in the index`,
            };
          const controller = parseEffectParts(await open(black(path)), PARTICLE_CLASSES);
          const playedIn = (held) =>
            restActions(controller, held)
              .map(({ action }) => action)
              .filter((action) => action.class === 'Tr2ActionPlayCurveSet');
          return {
            controller,
            rest: playedIn(),
            siege: playedIn(IN_SIEGE),
            warp: warpPlays(controller),
          };
        })().catch((error) => ({
          rest: [],
          siege: [],
          warp: [],
          problem: `${path}: ${error.message}`,
        }))
      );
    return controllers.get(path);
  };

  return async function particleRows({
    sets,
    controllers: paths,
    rangesLoop = false,
    locatorSets = [],
    radius = 0,
  }) {
    const problems = [];
    const hullControls = await Promise.all(paths.map(controllerPlays));
    for (const { problem } of hullControls) if (problem) problems.push(problem);
    const played = hullControls.flatMap(({ rest }) => rest);
    const warpPlayed = hullControls.flatMap(({ warp }) => warp);
    const siegePlayed = hullControls.flatMap(({ siege }) => siege);
    const hullMachines = hullControls.flatMap(({ controller }) => controller ?? []);
    const items = new Map();
    for (const set of sets) {
      for (const item of set.items ?? []) {
        if (!item.redFilePath) continue;
        const key = JSON.stringify([
          black(item.redFilePath),
          [item.scaling, item.rotation, item.translation],
        ]);
        if (!items.has(key)) items.set(key, { item, groups: new Set() });
        items.get(key).groups.add(set.visibilityGroup);
      }
    }
    const rows = [];
    const fired = [];
    const siegeRows = [];
    const onEvent = Object.fromEntries(Object.keys(EVENTS).map((event) => [event, []]));
    const shownHeld = { siege: [], warp: [] };
    for (const { item, groups } of items.values()) {
      const file = black(item.redFilePath);
      try {
        const bytes = await open(file);
        if (!bytes.includes(PARTICLE_SYSTEM)) continue;
        const root = parseEffectParts(bytes, PARTICLE_CLASSES);
        const options = { played, warpPlayed, placement: item, rangesLoop };
        for (const row of surveyEffect(root, options))
          rows.push({ file, groups: [...groups], ...row });
        for (const fires of [firedEmitters, standingEmitters])
          for (const burst of fires(root, { locatorSets, radius, placement: item }))
            fired.push({ groups: [...groups], ...burst });
        const sieged = { played: siegePlayed, warpPlayed, placement: item, rangesLoop, held: IN_SIEGE };
        for (const row of surveyEffect(parseEffectParts(bytes, PARTICLE_CLASSES), sieged))
          siegeRows.push({ file, groups: [...groups], ...row });
        for (const event of Object.keys(EVENTS))
          for (const burst of eventEmitters(parseEffectParts(bytes, PARTICLE_CLASSES), {
            event,
            controllers: hullMachines,
            locatorSets,
            radius,
            placement: item,
          }))
            onEvent[event].push({ groups: [...groups], ...burst });
        const reveals = {
          siege: { played: siegePlayed, held: IN_SIEGE },
          warp: { played: [...warpPlayed.map((play) => ({ ...play, over: true })), ...played] },
        };
        for (const [held, state] of Object.entries(reveals))
          for (const burst of revealedEmitters(() => parseEffectParts(bytes, PARTICLE_CLASSES), {
            rest: { played },
            state,
            locatorSets,
            radius,
            placement: item,
          }))
            shownHeld[held].push({ groups: [...groups], ...burst });
      } catch (error) {
        problems.push(`${file}: ${error.message}`);
      }
    }
    return { rows, siegeRows, fired, onEvent, shownHeld, problems };
  };
}
