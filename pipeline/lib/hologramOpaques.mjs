import { round4 } from './hologramSkins.mjs';

export const opaqueKey = ({ mesh, first, count, textures }) =>
  JSON.stringify([
    mesh,
    first,
    count,
    textures
      .map(({ name, resFilePath }) => [name, resFilePath])
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  ]);

export function opaqueModels(picks) {
  const models = new Map();
  for (const list of Object.values(picks))
    for (const part of list) {
      const key = opaqueKey(part);
      if (!models.has(key)) {
        const { mesh, first, count, textures } = part;
        models.set(key, { mesh, first, count, textures });
      }
    }
  return models;
}

export function opaqueEntries(picks, built) {
  const entries = {};
  for (const [hull, list] of Object.entries(picks)) {
    const byModel = new Map();
    for (const part of list) {
      const key = opaqueKey(part);
      const model = built.get(key);
      if (!model) continue;
      if (!byModel.has(key)) byModel.set(key, { ...model, mounts: [] });
      byModel
        .get(key)
        .mounts.push([0, part.part ?? 0, ...part.frame.map((value) => round4(value) || 0)]);
    }
    if (byModel.size > 0) entries[hull] = [...byModel.values()];
  }
  return entries;
}
