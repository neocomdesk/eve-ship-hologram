import { PARTICLE_CLASSES, parseEffectParts } from './lib/hologramEffectFile.mjs';
import { restActions } from './lib/hologramEffects.mjs';
import { firedEmitters } from './lib/hologramPropagators.mjs';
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
              warp: [],
              problem: `${path} is not in the index`,
            };
          const controller = parseEffectParts(await open(black(path)), PARTICLE_CLASSES);
          return {
            rest: restActions(controller)
              .map(({ action }) => action)
              .filter((action) => action.class === 'Tr2ActionPlayCurveSet'),
            warp: warpPlays(controller),
          };
        })().catch((error) => ({
          rest: [],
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
    for (const { item, groups } of items.values()) {
      const file = black(item.redFilePath);
      try {
        const bytes = await open(file);
        if (!bytes.includes(PARTICLE_SYSTEM)) continue;
        const root = parseEffectParts(bytes, PARTICLE_CLASSES);
        const options = { played, warpPlayed, placement: item, rangesLoop };
        for (const row of surveyEffect(root, options))
          rows.push({ file, groups: [...groups], ...row });
        for (const burst of firedEmitters(root, { locatorSets, radius, placement: item }))
          fired.push({ groups: [...groups], ...burst });
      } catch (error) {
        problems.push(`${file}: ${error.message}`);
      }
    }
    return { rows, fired, problems };
  };
}
