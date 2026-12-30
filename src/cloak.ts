export type CloakKeys = [time: number, value: number][];

export interface CloakLayer<Texture> {
  color: number[];
  noise: number[];
  map: Texture;
}

export interface CloakLook<Texture> {
  length: number;
  hidden: CloakKeys;
  lit: CloakKeys;
  bent: CloakKeys;
  noise: Texture;
  crossings: CloakLayer<Texture>[];
  shimmers: (CloakLayer<Texture> & { transform: number[]; scroll: number[] })[];
  bend: { factors: number[]; cells: number[]; map: Texture };
  starts: number[];
}

const SPHERE = 4;
const AXES = 3;

const isRow = (row: unknown) =>
  Array.isArray(row) && row.length === SPHERE && row.every(Number.isFinite);

const isKeys = (keys: unknown): keys is CloakKeys =>
  Array.isArray(keys) &&
  keys.length > 1 &&
  keys.every((key) => Array.isArray(key) && key.length === 2 && key.every(Number.isFinite));

const isLayers = (layers: unknown, rows: string[]) =>
  Array.isArray(layers) &&
  layers.length > 0 &&
  layers.every((layer) => typeof layer?.map === 'string' && rows.every((row) => isRow(layer[row])));

export function readCloak(value: unknown, starts: unknown): CloakLook<string> | null {
  const { length, hidden, lit, bent, noise, crossings, shimmers, bend } = (value ??
    {}) as Partial<CloakLook<string>>;
  if (!Array.isArray(starts) || starts.length < SPHERE || !starts.every(Number.isFinite)) return null;
  if (typeof length !== 'number' || !(length > 0) || typeof noise !== 'string') return null;
  if (!isKeys(hidden) || !isKeys(lit) || !isKeys(bent)) return null;
  if (!isLayers(crossings, ['color', 'noise'])) return null;
  if (!isLayers(shimmers, ['color', 'noise', 'transform', 'scroll'])) return null;
  if (!isLayers([bend], ['factors', 'cells'])) return null;
  return {
    length,
    hidden,
    lit,
    bent,
    noise,
    crossings: crossings!,
    shimmers: shimmers!,
    bend: bend!,
    starts,
  };
}

export const cloakMaps = <Texture>({ crossings, shimmers, bend }: CloakLook<Texture>) => [
  ...crossings.map(({ map }) => map),
  ...shimmers.map(({ map }) => map),
  bend.map,
];

export function withCloakTextures<From, To>(
  look: CloakLook<From>,
  textureOf: (map: From) => To,
  volumeOf: (map: From) => To
): CloakLook<To> {
  const worn = <Layer extends { map: From }>(layer: Layer) => ({
    ...layer,
    map: textureOf(layer.map),
  });
  return {
    ...look,
    noise: volumeOf(look.noise),
    crossings: look.crossings.map(worn),
    shimmers: look.shimmers.map(worn),
    bend: worn(look.bend),
  };
}

export function keyAt(keys: CloakKeys, time: number): number {
  const next = keys.findIndex(([at]) => at > time);
  if (next === 0) return keys[0]![1];
  if (next < 0) return keys[keys.length - 1]![1];
  const [[from, before], [to, after]] = [keys[next - 1]!, keys[next]!];
  return before + ((after - before) * (time - from)) / (to - from);
}

export interface Veil {
  hidden: number;
  lit: number;
  bent: number;
  centre: [number, number, number];
  reach: number;
}

const OPEN: Veil = { hidden: 0, lit: 1, bent: 0, centre: [0, 0, 0], reach: 0 };

export function veilAt(
  { hidden, lit, bent, starts }: CloakLook<unknown>,
  time: number,
  pick: number
): Veil {
  const [x = 0, y = 0, z = 0, radius = 0] = starts;
  const spots = Math.floor((starts.length - SPHERE) / AXES);
  const first = SPHERE + Math.min(spots - 1, Math.floor(pick * spots)) * AXES;
  const from = spots > 0 ? starts.slice(first, first + AXES) : [0, 0, 0];
  const away = Math.hypot(...from);
  const whole = radius + away;
  const share = keyAt(hidden, time);
  const cycle = bent[bent.length - 1]![0];
  return {
    hidden: share,
    lit: keyAt(lit, time),
    bent: keyAt(bent, cycle > 0 ? time % cycle : 0),
    centre: [x + from[0]!, y + from[1]!, z + from[2]!],
    reach: share * whole * (1 + Math.min(1, away / whole)),
  };
}

export function createCloak<Look extends CloakLook<unknown>>(random = Math.random) {
  let look: Look | null = null;
  let on = false;
  let time = 0;
  let pick = 0;
  const settle = () => {
    if (!look) return;
    if (on) time = look.length;
    else look = null;
  };
  return {
    want(next: Look | null, moving: boolean) {
      if (next && !on && (!look || time <= 0)) {
        time = 0;
        pick = random();
      }
      if (!next && on && look) time = Math.min(time, look.length);
      on = next !== null;
      if (next) look = next;
      if (!moving) settle();
    },
    advance(elapsed: number, moving: boolean) {
      if (!look) return;
      if (!moving) return settle();
      time += on ? elapsed : -elapsed;
      if (!on && time <= 0) look = null;
    },
    get look() {
      return look;
    },
    get moving() {
      return look !== null && (!on || time < look.length);
    },
    get time() {
      return time;
    },
    veil: (): Veil => (look ? veilAt(look, time, pick) : OPEN),
  };
}
