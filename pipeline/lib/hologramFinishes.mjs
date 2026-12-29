import { BlackReader } from './hologramBlack.mjs';
import { ALPHA_MAP } from './hologramEffects.mjs';

const SAILS = 'quad/quadsailsv5.fx';
const DETAIL = 'quad/quaddetailv5.fx';
const HEAT_DETAIL = 'quad/quadheatdetailv5.fx';

export const GENERIC_FILE = 'res:/dx9/model/spaceobjectfactory/generic.black';

const GENERIC_CLASSES = new Set([
  'EveSOFDataGeneric',
  'EveSOFDataGenericShader',
  'EveSOFDataGenericString',
  'EveSOFDataParameter',
  'EveSOFDataTexture',
]);
const GENERIC_MEMBERS = {
  areaShaderLocation: 'string',
  areaShaders: 'list',
  decalShaderLocation: 'string',
  decalShaderPrefix: 'string',
  decalShaders: 'list',
  defaultParameters: 'list',
  defaultTextures: 'list',
  doGenerateDepthArea: 'bool',
  materialPrefixes: 'list',
  name: 'string',
  parameters: 'list',
  patternMaterialPrefixes: 'list',
  resFilePath: 'string',
  resPathDefaultAlliance: 'string',
  resPathDefaultCeo: 'string',
  resPathDefaultCorp: 'string',
  shader: 'string',
  shaderLocation: 'string',
  shaderPrefix: 'string',
  shaderPrefixAnimated: 'string',
  str: 'string',
  transparencyTextureName: 'string',
  value: 4,
  variants: 'list',
};

export function shaderDefaults(bytes) {
  const generic = new BlackReader(bytes, {
    membersOf: (name) => (GENERIC_CLASSES.has(name) ? GENERIC_MEMBERS : undefined),
  }).object();
  return new Map(
    (generic.areaShaders ?? []).map(({ shader, defaultParameters }) => [
      shader,
      Object.fromEntries((defaultParameters ?? []).map(({ name, value }) => [name, value])),
    ])
  );
}

const textureOf = (area, name) =>
  area.textures?.find((texture) => texture.name === name)?.resFilePath;

const parametersOf = (area) =>
  Object.fromEntries((area.parameters ?? []).map(({ name, value }) => [name, value]));

function sailOf(area) {
  const data = parametersOf(area).SailsDetailData;
  const map = textureOf(area, 'SailsDetailMap');
  return data && map ? { sail: [data[0], data[1]], maps: [map] } : null;
}

function detailOf(area, defaults) {
  const heated = area.shader === HEAT_DETAIL;
  const names = ['Detail1Map', 'Detail2Map', heated ? 'Detail2Map' : 'Detail3Map'];
  const maps = names.map((name) => textureOf(area, name));
  if (!maps.every(Boolean)) return null;
  const given = { ...defaults.get(area.shader), ...parametersOf(area) };
  const data = (name) => given[name] ?? [1, 1, 0, 0];
  const colour = (name) => (given[name] ?? [0, 0, 0]).slice(0, 3);
  const third = data('Detail3Data');
  const [tile, , z, w] = heated ? data('SecondaryDetail2Data') : third;
  return {
    detail: [data('Detail1Data'), data('Detail2Data'), [tile, third[1], z, w]],
    selector: given.DetailSelector ?? [1, 1, 1, 1],
    albedo: colour('DetailAlbedoColor'),
    fresnel: colour('DetailFresnelColor'),
    maps: maps.map((map) => `${map}${ALPHA_MAP}`),
  };
}

const READERS = { [SAILS]: sailOf, [DETAIL]: detailOf, [HEAT_DETAIL]: detailOf };

export function finishesOf(areas, defaults) {
  const sets = [];
  const known = new Map();
  const ids = new Map();
  for (const area of areas) {
    const finish = READERS[area.shader]?.(area, defaults);
    if (!finish) continue;
    const key = JSON.stringify(finish);
    if (!known.has(key)) known.set(key, sets.push(finish));
    ids.set(area, known.get(key));
  }
  return { sets, idOf: (area) => ids.get(area) ?? 0 };
}

export const finishTextures = (picks) =>
  Object.values(picks).flatMap(({ sets }) => sets.flatMap(({ maps }) => maps));

export function finishesEntry({ sets, runs }, files) {
  const named = sets.map(({ maps, ...set }) => {
    const found = maps.map((map) => files.get(map));
    return found.every(Boolean) ? { ...set, maps: found } : null;
  });
  return { sets: named, runs };
}
