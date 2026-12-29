const SAILS = 'quad/quadsailsv5.fx';

const sailOf = (area) => {
  if (area.shader !== SAILS) return null;
  const data = area.parameters?.find(({ name }) => name === 'SailsDetailData')?.value;
  const map = area.textures?.find(({ name }) => name === 'SailsDetailMap')?.resFilePath;
  return data && map ? [data[0], data[1], map] : null;
};

export function sailsOf(areas) {
  const sets = [];
  const known = new Map();
  const ids = new Map();
  for (const area of areas) {
    const sail = sailOf(area);
    if (!sail) continue;
    const key = JSON.stringify(sail);
    if (!known.has(key)) known.set(key, sets.push(sail));
    ids.set(area, known.get(key));
  }
  return { sets, idOf: (area) => ids.get(area) ?? 0 };
}

export function sailsEntry({ sets, runs }, files) {
  const named = sets.map(([tile, angle, map]) => [tile, angle, files.get(map) ?? null]);
  return { sets: named, runs };
}
