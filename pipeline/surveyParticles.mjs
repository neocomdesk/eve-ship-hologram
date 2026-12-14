import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseHull, readChildSets, readControllers } from './blackLights.mjs';
import { hullTypes, openClient, readHullTables } from './client.mjs';
import { CACHE_ROOT } from './lib/cacheRoot.mjs';
import { parseFactionGroups } from './lib/hologramEffects.mjs';
import { createParticleReader } from './particles.mjs';

const USAGE = `Usage: node pipeline/surveyParticles.mjs [options]

  --cache-dir <dir>  the client files (default: ~/.cache/eve-ship-hologram/client)
  --only <hulls>     comma-separated hull names
  --json <file>      write every particle system found, with its settings
  --ranges-loop      take every curve set range as looped (the file's flag is taken otherwise)
`;

const { values } = parseArgs({
  options: {
    'cache-dir': { type: 'string', default: join(CACHE_ROOT, 'client') },
    only: { type: 'string' },
    json: { type: 'string' },
    'ranges-loop': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const { open, exists } = await openClient(resolve(values['cache-dir']));
const tables = await readHullTables();
const only = values.only ? new Set(values.only.split(',')) : null;

const wearers = new Map();
for (const [typeId, hull] of hullTypes(tables)) {
  if (only && !only.has(hull)) continue;
  const faction = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofFactionName;
  if (!wearers.has(hull)) wearers.set(hull, new Set());
  if (faction) wearers.get(hull).add(faction);
}

const factionGroups = new Map();
async function groupsOf(faction) {
  if (!factionGroups.has(faction))
    factionGroups.set(
      faction,
      open(`res:/dx9/model/spaceobjectfactory/factions/${faction}.black`)
        .then(parseFactionGroups)
        .catch(() => [])
    );
  return factionGroups.get(faction);
}

const particleRows = createParticleReader(open, exists);
const rows = [];
const problems = new Set();
for (const [hull, factions] of [...wearers].sort(([a], [b]) => a.localeCompare(b))) {
  let parsed;
  try {
    parsed = parseHull(await open(`res:/dx9/model/spaceobjectfactory/hulls/${hull}.black`));
  } catch (error) {
    problems.add(`${hull}: ${error.message}`);
    continue;
  }
  const worn = new Set((await Promise.all([...factions].map(groupsOf))).flat());
  const found = await particleRows({
    sets: readChildSets(parsed),
    controllers: readControllers(parsed),
    rangesLoop: values['ranges-loop'],
  });
  for (const problem of found.problems) problems.add(`${hull}: ${problem}`);
  for (const row of found.rows)
    rows.push({
      hull,
      ...row,
      worn: row.groups.some((group) => worn.has(group)),
    });
}

const shown = rows.filter((row) => row.worn);
const hullsOf = (list) => new Set(list.map((row) => row.hull)).size;
const table = (list, key) => {
  const counts = {};
  for (const row of list) {
    const name = key(row);
    counts[name] ??= { systems: 0, hulls: new Set() };
    counts[name].systems += 1;
    counts[name].hulls.add(row.hull);
  }
  return Object.fromEntries(
    Object.entries(counts)
      .sort(([, a], [, b]) => b.systems - a.systems)
      .map(([name, { systems, hulls }]) => [name, `${systems} on ${hulls.size} hulls`])
  );
};
const emitsAtRest = (row) => ['steady', 'bursts', 'unsteered'].includes(row.state);
console.log(
  `${rows.length} particle systems on ${hullsOf(rows)} hulls; ${shown.length} on ${hullsOf(shown)} hulls in a set a faction wears`
);
console.log(
  'worn, by kind and rest state:',
  table(shown, (row) => `${row.kind} ${row.state}`)
);
console.log(
  'worn, by kind:',
  table(shown, (row) => row.kind)
);
console.log(
  'worn, by rest state:',
  table(shown, (row) => row.state)
);
console.log(
  'worn, emitting at rest, by kind:',
  table(shown.filter(emitsAtRest), (row) => row.kind)
);
console.log(
  'worn, under an effect propagator:',
  table(
    shown.filter((row) => row.propagator !== null),
    (row) => row.propagator
  )
);
const warped = shown.filter((row) => row.warp);
console.log(
  'worn, warp-keyed:',
  table(warped, (row) => row.kind)
);
const stopped = shown.filter((row) => row.warpOff);
console.log(
  'worn, on at rest and stopped by warp:',
  table(stopped, (row) => row.kind)
);
const keys = new Set(rows.map((row) => `${row.hull} ${row.file} ${row.path} ${row.at}`));
if (keys.size !== rows.length) console.log(`${rows.length - keys.size} rows repeat another`);
const warpFog = new Map();
for (const row of warped.filter((row) => row.kind === 'fog'))
  warpFog.set(`${row.hull} ${row.file}`, (warpFog.get(`${row.hull} ${row.file}`) ?? 0) + 1);
for (const [where, count] of warpFog) console.log(`  warp fog: ${where}: ${count}`);
for (const problem of problems) console.log(`problem: ${problem}`);
if (values.json) await writeFile(values.json, JSON.stringify(rows, null, 1));
