import { BlackReader, stringTables } from './hologramBlack.mjs';
import { attachedReach, shining } from './hologramPointLights.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const BANNER_SHADER_FILE = 'res:/dx9/model/spaceobjectfactory/generic.black';
export const LOGO_USAGES = [0, 1];

const LAYER_MAPS = ['Layer1Map', 'Layer2Map', 'MaskMap'];
const NO_BONE = 0x7fffffff;
const SHADER = 'EveSOFDataGenericShader';
const SHADER_CLASSES = {
  [SHADER]: {
    shader: 'string',
    doGenerateDepthArea: 'bool',
    defaultTextures: 'list',
    defaultParameters: 'list',
  },
  EveSOFDataTexture: { name: 'string', resFilePath: 'string' },
  EveSOFDataParameter: { name: 'string', value: 4 },
};

export function bannerShader(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const member = strings.indexOf('bannerShader');
  const kind = strings.indexOf(SHADER);
  for (let at = dataStart; member >= 0 && at < bytes.length - 8; at++) {
    if (bytes.readUInt16LE(at) !== member || bytes.readUInt16LE(at + 6) !== kind) continue;
    const reader = new BlackReader(bytes, { membersOf: (name) => SHADER_CLASSES[name] });
    reader.offset = at + 2;
    const shader = reader.body({});
    const maps = LAYER_MAPS.map(
      (name) => shader.defaultTextures?.find((map) => map.name === name)?.resFilePath
    );
    const value = (name) => shader.defaultParameters?.find((one) => one.name === name)?.value;
    const [layer1, layer2, scroll, color] = [
      'Layer1Transform',
      'Layer2Transform',
      'LayerScroll',
      'Color',
    ].map(value);
    if (shader.unreadable || maps.includes(undefined) || !layer1 || !layer2 || !scroll || !color)
      break;
    return {
      maps,
      layer1: layer1.map(round5),
      layer2: layer2.map(round5),
      scroll: scroll.map(round5),
      color: color.slice(0, 3).map(round5),
    };
  }
  throw new Error('the banner shader could not be read');
}

const first = (value, fallback) => (Array.isArray(value) ? value[0] : (value ?? fallback));

function turned([x, y, z, w], [a, b, c]) {
  const cx = y * c - z * b + w * a;
  const cy = z * a - x * c + w * b;
  const cz = x * b - y * a + w * c;
  return [a + 2 * (y * cz - z * cy), b + 2 * (z * cx - x * cz), c + 2 * (x * cy - y * cx)];
}

function bannerLight(item, position, rotation, scaling, centre, size) {
  const { light } = item;
  const lit = shining({
    brightness: light.intensity ?? 1,
    color: [1, 1, 1],
    ...attachedReach(light, Math.max(...scaling), 1),
    noiseAmplitude: light.noiseAmplitude ?? 0,
  });
  if (!(lit.radius > 0 && lit.light[0] > 0)) return null;
  const moved = turned(rotation, light.translation ?? [0, 0, 0]);
  const row = [
    ...position.map((value, axis) => round5((value + moved[axis] - centre[axis]) / size)),
    round5(lit.radius / size),
    round4(lit.light[0]),
    round4(light.saturation ?? 1),
    item.usage ?? 0,
  ];
  return { row, inner: round4(lit.inner ?? 0) };
}

export function pickBanners({ sets, centre, size }, groups, parts) {
  const items = [];
  const lights = [];
  for (const set of sets) {
    if (!groups.includes(set.visibilityGroup ?? 'primary')) continue;
    for (const item of set.items) {
      const usage = item.usage ?? 0;
      if (!LOGO_USAGES.includes(usage)) continue;
      const position = item.position ?? [0, 0, 0];
      const rotation = item.rotation ?? [0, 0, 0, 1];
      const scaling = item.scaling ?? [1, 1, 1];
      const bone = item.boneIndex ?? NO_BONE + 1;
      items.push([
        usage,
        ...position.map((value, axis) => round5((value - centre[axis]) / size)),
        ...rotation.map(round5),
        ...scaling.map((value) => round5(value / size)),
        round4(first(item.angleX, 0)),
        round4(first(item.angleY, 0)),
        bone <= NO_BONE ? (parts?.[bone] ?? 0) : 0,
      ]);
      const light = item.light && bannerLight(item, position, rotation, scaling, centre, size);
      if (light) lights.push(light);
    }
  }
  return items.length > 0
    ? { items, lights: lights.map(({ row }) => row), inners: lights.map(({ inner }) => inner) }
    : null;
}
