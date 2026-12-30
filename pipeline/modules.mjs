import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beamEntry, beamLayers, parseShipBeam } from './lib/hologramBeams.mjs';
import { parseEffectParts, parseFirst } from './lib/hologramEffectFile.mjs';
import { cloakLook, cloakMaps, CLOAKS, convertedCloak } from './lib/hologramCloaks.mjs';
import { effectMeshes, effectTextures } from './lib/hologramEffectEntry.mjs';
import {
  BURST_CLASSES,
  BURSTS,
  DAMAGE_CLASSES,
  OVERLAY_CLASSES,
  overlayLook,
  shieldLook,
  OVERLAYS,
  SHIP_BEAMS,
} from './lib/hologramModules.mjs';
import { playedDraws, playedEntry } from './lib/hologramPlayed.mjs';
import { readBeam } from './weapons.mjs';

const RACES = 'res:/dx9/model/spaceobjectfactory/races/';

const shownOf = ({ layers }) => ({ layers: layers.map((samples) => samples.find(Boolean)) });

export async function readModuleLooks({ open, races, readMesh }) {
  const problems = [];
  const shields = {};
  for (const race of races) {
    try {
      const bytes = await open(`${RACES}${race}.black`);
      const look = shieldLook(parseFirst(bytes, 'EveSOFDataRaceDamage', DAMAGE_CLASSES));
      if (look) shields[race] = look;
      else problems.push(`race ${race}: it names no shield look`);
    } catch (error) {
      problems.push(`race ${race}: ${error.message}, so its shield modules show nothing`);
    }
  }
  const overlays = {};
  for (const [name, path] of Object.entries(OVERLAYS)) {
    try {
      overlays[name] = overlayLook(parseEffectParts(await open(path), OVERLAY_CLASSES));
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  const cloaks = {};
  for (const [name, path] of Object.entries(CLOAKS)) {
    try {
      cloaks[name] = cloakLook(parseEffectParts(await open(path), OVERLAY_CLASSES));
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  const played = {};
  const meshes = new Map();
  for (const [name, path] of Object.entries(BURSTS)) {
    try {
      const draws = playedDraws(parseEffectParts(await open(path), BURST_CLASSES));
      for (const mesh of effectMeshes([shownOf(draws)]))
        if (!meshes.has(mesh)) meshes.set(mesh, await readMesh(mesh));
      problems.push(...draws.skipped.map((what) => `module look ${name}: drawn without ${what}`));
      played[name] = draws;
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  const beams = {};
  for (const [name, path] of Object.entries(SHIP_BEAMS)) {
    try {
      const draws = parseShipBeam(await open(path));
      const beam = await readBeam(draws, open, readMesh);
      if (!beam) throw new Error('it has no layer the viewer draws');
      problems.push(...draws.skipped.map((what) => `module look ${name}: drawn without ${what}`));
      beams[name] = beam;
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  return { shields, overlays, cloaks, played, beams, meshes, problems };
}

const partsOf = ({ shields, overlays }) => [
  ...Object.values(shields),
  ...Object.values(overlays).flatMap(({ layers }) => layers),
];

export const moduleTextures = (looks) => [
  ...new Set([
    ...partsOf(looks).flatMap(({ maps }) => maps),
    ...Object.values(looks.cloaks).flatMap(cloakMaps),
    ...effectTextures(Object.values(looks.played).map(shownOf)),
    ...effectTextures(Object.values(looks.beams).map(({ draws }) => beamLayers(draws))),
  ]),
];

export async function writeModuleLooks({ looks, ships, shapes, veils, files, out }) {
  const problems = [];
  const written = {};
  const converted = (part) => {
    const maps = part.maps.map((map) => files.get(map));
    return maps.includes(undefined) ? null : { ...part, maps };
  };
  const save = async (name, value) => {
    const text = JSON.stringify(value);
    const file = `${name}.${createHash('md5').update(text).digest('hex').slice(0, 8)}`;
    await mkdir(join(out, 'modules'), { recursive: true });
    await writeFile(join(out, 'modules', `${file}.json`), text);
    written[name] = file;
  };
  const races = {};
  for (const [race, look] of Object.entries(looks.shields)) {
    const shield = converted(look);
    if (shield) races[race] = { shield };
    else problems.push(`race ${race}: a shield texture could not be converted`);
  }
  const known = Object.entries(ships).filter(([, [hull, race]]) => shapes[hull] && races[race]);
  await save('tank', { races, shapes, ships: Object.fromEntries(known) });
  for (const [name, look] of Object.entries(looks.overlays)) {
    const layers = look.layers.map(converted);
    if (layers.includes(null)) problems.push(`module look ${name}: a texture could not be converted`);
    else await save(name, { ...look, layers });
  }
  await save('cloakStarts', veils);
  for (const [name, look] of Object.entries(looks.cloaks)) {
    const cloak = convertedCloak(look, files);
    if (cloak) await save(name, cloak);
    else problems.push(`module look ${name}: a texture could not be converted`);
  }
  for (const [name, draws] of Object.entries(looks.played)) {
    try {
      await save(name, playedEntry(draws, looks.meshes, files));
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  for (const [name, { draws, meshes }] of Object.entries(looks.beams)) {
    try {
      await save(name, { kind: 'beam', ...beamEntry(draws, meshes, files) });
    } catch (error) {
      problems.push(`module look ${name}: ${error.message}, so it is not drawn`);
    }
  }
  return { files: written, problems };
}
