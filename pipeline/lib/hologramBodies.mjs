import { isBody } from './hologramSubsystems.mjs';

const hullOf = (key) => key.split('__')[0];
const hasKeys = (value) => Object.keys(value).length > 0;

function splitRows(rows = {}) {
  const own = {};
  const byBody = {};
  for (const [key, row] of Object.entries(rows)) {
    const hull = hullOf(key);
    if (isBody(hull)) (byBody[hull] ??= {})[key] = row;
    else own[key] = row;
  }
  return { own, byBody };
}

export function splitTables(tables) {
  const main = {};
  const bodies = {};
  for (const [name, table] of Object.entries(tables)) {
    if (table === null || typeof table !== 'object' || Array.isArray(table)) {
      main[name] = table;
      continue;
    }
    const { own, byBody } = splitRows(table);
    main[name] = own;
    for (const [body, rows] of Object.entries(byBody)) (bodies[body] ??= {})[name] = rows;
  }
  return { main, bodies };
}

const namesIn = (parts) => new Set(Object.values(parts).flat());

const filesOf = (files, names) =>
  Object.fromEntries(Object.entries(files ?? {}).filter(([name]) => names.has(name)));

export function splitPaint(written) {
  const { parts, normals, surfaces, looks, pattern } = written;
  const split = {
    parts: splitRows(parts),
    looks: splitRows(looks),
    hulls: splitRows(pattern?.hulls),
    hullMaterials: splitRows(pattern?.hullMaterials),
  };
  const worn = {};
  for (const [field, { byBody }] of Object.entries(split))
    for (const [body, rows] of Object.entries(byBody)) (worn[body] ??= {})[field] = rows;
  if (!hasKeys(worn)) return { paint: written, worn };
  for (const own of Object.values(worn)) {
    if (!own.parts) continue;
    const names = namesIn(own.parts);
    for (const [field, files] of Object.entries({ normals, surfaces })) {
      const named = filesOf(files, names);
      if (hasKeys(named)) own[field] = named;
    }
  }
  const paint = { ...written };
  const keep = (into, field, rows) => {
    if (hasKeys(rows)) into[field] = rows;
    else delete into[field];
  };
  keep(paint, 'parts', split.parts.own);
  keep(paint, 'looks', split.looks.own);
  const names = namesIn(split.parts.own);
  keep(paint, 'normals', filesOf(normals, names));
  keep(paint, 'surfaces', filesOf(surfaces, names));
  if (pattern) {
    paint.pattern = { ...pattern, hulls: split.hulls.own };
    keep(paint.pattern, 'hullMaterials', split.hullMaterials.own);
  }
  return { paint, worn };
}
