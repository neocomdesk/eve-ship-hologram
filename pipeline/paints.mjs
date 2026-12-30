import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { factionSet, parseResPathInsert } from './lib/hologramSkins.mjs';
import {
  factionPatternMaterial,
  materialSetLook,
  parsePattern,
  patternLayers,
  patternPlaces,
  skinChoices,
  wornInsert,
} from './lib/hologramPaints.mjs';
import { splitPaint } from './lib/hologramBodies.mjs';
import { bodyParts } from './lib/hologramSubsystems.mjs';

const SOF = 'res:/dx9/model/spaceobjectfactory';
const UNNAMED_MATERIAL = { diffuse: [0, 0, 0], fresnel: [0, 0, 0], dust: [0, 0, 0], gloss: 0 };
const hashOf = (text) => createHash('md5').update(text).digest('hex').slice(0, 8);

export async function planPaints({
  tables,
  types,
  bodies = {},
  hullParts,
  inserts,
  factions,
  open,
  exists,
  recordFile,
  factionPaint,
  readSurface,
  problems,
}) {
  const looks = new Map(
    [...tables.materialSets].map(([id, row]) => [id, materialSetLook(row)])
  );
  const drawnAs = (type) => [types[type][0], ...(bodies[types[type][0]] ?? [])];
  const ownFaction = (set, type) => looks.get(set)?.faction ?? types[type]?.[1];
  const skinFactions = new Map();
  const skinInserts = new Map();
  const reachable = skinChoices({
    skins: tables.skins.values(),
    materials: tables.skinMaterials,
    built: new Set(Object.keys(types).map(Number)),
    drawable: (set, type) => looks.has(set) && ownFaction(set, type) !== undefined,
  });
  const covered = new Map();
  for (const [type, list] of Object.entries(reachable))
    for (const [, , set] of list) covered.set(set, [...(covered.get(set) ?? []), Number(type)]);
  for (const [set, typeIds] of covered) {
    const faction = looks.get(set).faction;
    if (!faction) continue;
    const hulls = [...new Set(typeIds.flatMap(drawnAs))];
    skinFactions.set(faction, [...(skinFactions.get(faction) ?? []), ...hulls]);
  }
  const paints = new Map();
  const notes = [];
  for (const [faction, hulls] of skinFactions) {
    const file = recordFile('factions', faction);
    if (!file) {
      problems.push(`SKIN faction ${faction}: no faction file, so its SKINs are not listed`);
      continue;
    }
    try {
      const bytes = await open(file);
      skinInserts.set(faction, parseResPathInsert(bytes));
      const paint = await factionPaint(faction, bytes, [...new Set(hulls)], notes);
      if (paint) paints.set(faction, paint);
    } catch (error) {
      problems.push(`SKIN faction ${faction}: ${error.message}`);
    }
  }
  if (notes.length > 0) {
    const named = [...new Set(notes.map((note) => note.split(':')[0].replace('faction ', '')))];
    problems.push(
      `SKIN factions: ${notes.length} notes on ${named.length} factions (${named.slice(0, 5).join(', ')}${named.length > 5 ? ', ...' : ''}), as for the ship factions above`
    );
  }
  const drawn = (set, type) => {
    const faction = looks.get(set).faction;
    return faction ? paints.has(faction) : factions[types[type][1]] !== undefined;
  };
  const choices = {};
  for (const [type, list] of Object.entries(reachable)) {
    const kept = list.filter(([, , set]) => drawn(set, Number(type)));
    if (kept.length > 0) choices[type] = kept;
  }

  const surface = async (name, what) => {
    if (exists(`${SOF}/materials/${name}.black`)) return readSurface(name);
    problems.push(`${what}: no material ${name}, so it is left out`);
    return null;
  };
  const patterns = new Map();
  const readPatternFile = async (name) => {
    if (patterns.has(name)) return patterns.get(name);
    const file = recordFile('patterns', name);
    let pattern = null;
    if (!file) problems.push(`SKIN pattern ${name}: no pattern file, so it is not drawn`);
    else {
      try {
        pattern = parsePattern(await open(file));
        if (!pattern) problems.push(`SKIN pattern ${name}: a SOF6 pattern, so it is not drawn`);
      } catch (error) {
        problems.push(`SKIN pattern ${name}: ${error.message}, so it is not drawn`);
      }
    }
    patterns.set(name, pattern);
    return pattern;
  };

  const defaults = new Map();
  const patternDefault = async (faction) => {
    if (!defaults.has(faction)) {
      const file = recordFile('factions', faction);
      defaults.set(faction, file ? factionPatternMaterial(await open(file)) : null);
    }
    const name = defaults.get(faction);
    return name ? surface(name, `SKIN faction ${faction}`) : null;
  };
  const unnamedMaterial = async (layer, faction) =>
    (layer.source === 4 && faction && (await patternDefault(faction))) || UNNAMED_MATERIAL;
  const missingMasks = new Set();
  const sets = [];
  const skinPairs = new Map();
  const lookKeys = new Map();
  const masks = new Set();
  const entries = new Map();
  for (const [set, typeIds] of covered) {
    const look = looks.get(set);
    const kept = typeIds.filter((type) => choices[type]?.some(([, , id]) => id === set));
    if (kept.length === 0) continue;
    const what = `SKIN material set ${set}`;
    const entry = {};
    if (look.faction) Object.assign(entry, { faction: look.faction, colors: paints.get(look.faction) });
    if (look.materials) {
      const materials = await Promise.all(
        look.materials.map((name) => (name ? surface(name, what) : null))
      );
      if (materials.some(Boolean)) entry.materials = materials;
    }
    const pattern = look.pattern && (await readPatternFile(look.pattern.name));
    const layers = pattern && patternLayers(pattern, look.pattern.materials);
    if (layers) {
      const hulls = {};
      for (const type of kept) {
        for (const hull of drawnAs(type)) {
          const rows = patternPlaces(pattern, layers, bodyParts(hull)?.[0] ?? hull);
          if (rows) hulls[hull] = rows;
        }
      }
      if (Object.keys(hulls).length > 0) {
        const hullMaterials = {};
        const drawnLayers = await Promise.all(
          layers.map(async (drawn, i) => {
            if (!drawn) return null;
            const { unnamed, ...layer } = drawn;
            if (!exists(layer.mask)) {
              if (!missingMasks.has(layer.mask))
                problems.push(
                  `SKIN pattern ${look.pattern.name}: its mask ${layer.mask} is not in the client, so that layer is not drawn`
                );
              missingMasks.add(layer.mask);
              return null;
            }
            let material = layer.material ? await surface(layer.material, what) : null;
            if (layer.material && !material) return null;
            if (unnamed) {
              material = await unnamedMaterial(layer, look.faction);
              if (!look.faction)
                for (const type of kept) {
                  const own = await unnamedMaterial(layer, types[type][1]);
                  if (own === material) continue;
                  for (const hull of drawnAs(type))
                    if (hulls[hull]) (hullMaterials[hull] ??= [null, null])[i] = own;
                }
            }
            masks.add(layer.mask);
            return { ...layer, material };
          })
        );
        entry.pattern = {
          layers: drawnLayers,
          hulls,
          ...(Object.keys(hullMaterials).length > 0 ? { hullMaterials } : {}),
        };
      }
    }
    const pairs = kept.flatMap((type) => drawnAs(type).map((hull) => [hull, types[type][1]]));
    for (const [hull, typeFaction] of pairs) {
      if (look.faction && look.faction !== typeFaction) {
        skinPairs.set(`${hull}__${look.faction}`, [hull, look.faction]);
        lookKeys.set(set, {
          ...lookKeys.get(set),
          [`${hull}__${typeFaction}`]: `${hull}__${look.faction}`,
        });
      }
      const parts = hullParts[hull];
      if (!parts) continue;
      const faction = look.faction ?? typeFaction;
      const insert = wornInsert(look.insert, inserts[faction] ?? skinInserts.get(faction) ?? null);
      const worn = parts.map((part) => part && factionSet(part, insert, exists));
      const plain = parts.map((part) => part && factionSet(part, inserts[typeFaction], exists));
      if (worn.every((part, i) => part?.name === plain[i]?.name)) continue;
      for (const part of worn) if (part) sets.push(part);
      entry.parts ??= {};
      entry.parts[`${hull}__${typeFaction}`] = worn.map((part) => part?.name ?? null);
    }
    entries.set(set, entry);
  }
  return { choices, entries, sets, masks: [...masks], skinPairs: [...skinPairs.values()], lookKeys };
}

export async function writePaints({
  looks,
  out,
  plan,
  shipTypes,
  hulls,
  hashed,
  maskFiles,
  normals,
  surfaces,
  named,
  problems,
  bodyLooks = {},
}) {
  const plain = new Set(Object.values(hulls).flat().map((name) => hashed.get(name)));
  const worn = new Set();
  const chosen = new Map();
  const copies = new Set();
  const webp = (file) => readFile(join(out, 'sets', `${file}.webp`));
  const shared = async (files, name, base) => {
    const key = `${files === normals} ${name}`;
    if (!chosen.has(key)) {
      const own = files[name];
      const same = base && files[base] && (await webp(own)).equals(await webp(files[base]));
      if (same && !named.has(own)) copies.add(own);
      chosen.set(key, same ? files[base] : own);
    }
    return chosen.get(key);
  };
  const folder = join(out, 'paints');
  await mkdir(folder, { recursive: true });
  const files = {};
  for (const [set, entry] of plan.entries) {
    const written = { ...entry, ...(looks.has(set) ? { looks: looks.get(set) } : {}) };
    if (entry.pattern) {
      const layers = entry.pattern.layers.map((layer) => {
        if (!layer) return null;
        const mask = maskFiles.get(layer.mask);
        if (!mask) problems.push(`SKIN material set ${set}: pattern mask ${layer.mask} was not converted`);
        return mask ? { ...layer, mask } : null;
      });
      if (layers.some(Boolean)) written.pattern = { ...entry.pattern, layers };
      else delete written.pattern;
    }
    if (entry.parts) {
      written.parts = Object.fromEntries(
        Object.entries(entry.parts).map(([key, names]) => [
          key,
          names.map((name) => (name === null ? null : (hashed.get(name) ?? null))),
        ])
      );
      for (const [key, names] of Object.entries(written.parts)) {
        const bases = (hulls[key] ?? hulls[key.split('__')[0]] ?? []).map((name) => hashed.get(name));
        for (const [i, name] of names.entries()) {
          if (name === null || plain.has(name)) continue;
          worn.add(name);
          for (const [kind, files] of [
            ['normals', normals],
            ['surfaces', surfaces],
          ]) {
            if (!(name in files)) continue;
            written[kind] ??= {};
            written[kind][name] = await shared(files, name, bases[i]);
          }
        }
      }
    }
    const { paint, worn: wornByBodies } = splitPaint(written);
    for (const [body, look] of Object.entries(wornByBodies)) (bodyLooks[body] ??= {})[set] = look;
    const text = JSON.stringify(paint);
    const name = `${set}.${hashOf(text)}`;
    await writeFile(join(folder, `${name}.json`), text);
    files[set] = name;
  }
  for (const name of worn) {
    delete normals[name];
    delete surfaces[name];
  }
  for (const file of copies) await rm(join(out, 'sets', `${file}.webp`));
  const types = Object.fromEntries(
    Object.entries(plan.choices).filter(([type]) => type in shipTypes)
  );
  const text = JSON.stringify({ types, files });
  const name = `index.${hashOf(text)}`;
  await writeFile(join(folder, `${name}.json`), text);
  return name;
}
