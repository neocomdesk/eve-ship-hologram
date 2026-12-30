import {
  MAX_LIGHT_PROFILES,
  MAX_POINT_LIGHTS,
  MOST_ENGINE_GAIN,
  PROFILE_SAMPLES,
  SPARE_LIGHTS,
  type PackedPointLights,
} from './pointLights.ts';

export const TABLE_WIDTH = 1024;
export const GRID_CELLS = 8192;
export const DIRECTED = 0x8000;
export const RIDES = 0x4000;
export const POWERED = 0x2000;
export const COUNT_BITS = 12;
export const PROFILE_BASE = GRID_CELLS / 4;
export const LIGHT_BASE = PROFILE_BASE + (MAX_LIGHT_PROFILES * PROFILE_SAMPLES) / 4;
export const LIGHT_TEXELS = 4;
const TEXEL_ENTRIES = 8;
const ROW_WORDS = TABLE_WIDTH * 4;
const ROUNDING = 1e-3;
const THINNEST = 1e-3;
export const RIDER_SLACK = 0.02;

export interface Box {
  low: number[];
  high: number[];
}

export interface LightGrid {
  cells: number[];
  low: number[];
  scale: number[];
}

export function gridOver({ low, high }: Box): LightGrid {
  const wide = low.map((value, axis) => {
    const across = high[axis]! - value;
    return Number.isFinite(across) ? Math.max(across, THINNEST) : 1;
  });
  const cells = [1, 1, 1];
  let left = GRID_CELLS;
  const thinnest = [0, 1, 2].toSorted((a, b) => wide[a]! - wide[b]!);
  thinnest.forEach((axis, i) => {
    const across = thinnest.slice(i).reduce((product, other) => product * wide[other]!, 1);
    const side = (across / left) ** (1 / (3 - i));
    cells[axis] = Math.max(1, Math.floor(wide[axis]! / side + ROUNDING));
    left = Math.floor(left / cells[axis]!);
  });
  return {
    cells,
    low: low.map((value) => (Number.isFinite(value) ? value : 0)),
    scale: cells.map((count, axis) => count / wide[axis]!),
  };
}

let hits = new Uint32Array(1 << 16);

function binned({ cells, low, scale }: LightGrid, spots: Float32Array, marks: Uint16Array): number {
  const [across, up] = cells as [number, number, number];
  let found = 0;
  const first = [0, 0, 0];
  const last = [0, 0, 0];
  const gaps = cells.map((count) => new Float64Array(count));
  for (let light = 0; light < marks.length; light++) {
    const slack = marks[light]! & RIDES ? RIDER_SLACK : 0;
    const gain = marks[light]! & POWERED ? MOST_ENGINE_GAIN : 1;
    const radius = spots[light * 4 + 3]! * gain + slack;
    for (let axis = 0; axis < 3; axis++) {
      const count = cells[axis]!;
      const step = scale[axis]!;
      const at = (spots[light * 4 + axis]! - low[axis]!) * step;
      const reach = radius * step + ROUNDING;
      const inside = (cell: number) => Math.min(count - 1, Math.max(0, Math.floor(cell)));
      first[axis] = inside(at - reach);
      last[axis] = inside(at + reach);
      for (let cell = first[axis]!; cell <= last[axis]!; cell++) {
        const below = cell === 0 ? 0 : cell - ROUNDING - at;
        const above = cell === count - 1 ? 0 : at - cell - 1 - ROUNDING;
        const gap = Math.max(0, below, above) / step;
        gaps[axis]![cell] = gap * gap;
      }
    }
    const most = radius * radius;
    const [gapsX, gapsY, gapsZ] = gaps as [Float64Array, Float64Array, Float64Array];
    const room = cells[0]! * cells[1]! * cells[2]!;
    if (found + room > hits.length) {
      const grown = new Uint32Array(hits.length * 2);
      grown.set(hits);
      hits = grown;
    }
    for (let z = first[2]!; z <= last[2]!; z++)
      for (let y = first[1]!; y <= last[1]!; y++) {
        const gap = gapsZ[z]! + gapsY[y]!;
        if (gap >= most) continue;
        const row = across * (y + up * z);
        for (let x = first[0]!; x <= last[0]!; x++)
          if (gap + gapsX[x]! < most) hits[found++] = ((row + x) << 16) | marks[light]!;
      }
  }
  return found;
}

export function placeLights(
  table: Uint32Array<ArrayBuffer>,
  { spots, hues, aims, spreads }: PackedPointLights,
  count: number
): void {
  const floats = new Float32Array(table.buffer, 0, table.length);
  for (let i = 0; i < count; i++) {
    const at = (LIGHT_BASE + i * LIGHT_TEXELS) * 4;
    for (let k = 0; k < 4; k++) {
      floats[at + k] = spots[i * 4 + k]!;
      floats[at + 4 + k] = k < 3 ? hues[i * 4 + k]! : spreads[i * 4 + 3]!;
      floats[at + 8 + k] = aims[i * 4 + k]!;
      floats[at + 12 + k] = k < 2 ? spreads[i * 4 + k]! : 0;
    }
  }
}

export const strayed = ({ spots, riders }: PackedPointLights, binned: Float32Array) =>
  riders.some(({ slot }) => {
    const moved = [0, 1, 2].map((axis) => spots[slot * 4 + axis]! - binned[slot * 4 + axis]!);
    return Math.hypot(...moved) > RIDER_SLACK - ROUNDING;
  });

export function lightTable(
  grid: LightGrid,
  lights: PackedPointLights,
  count: number,
  held?: Uint32Array<ArrayBuffer>
): Uint32Array<ArrayBuffer> {
  const { spots, aims, spreads, profiles } = lights;
  const lit = Math.min(count, MAX_POINT_LIGHTS + SPARE_LIGHTS);
  const marks = new Uint16Array(lit);
  for (let i = 0; i < lit; i++) {
    const directed = aims[i * 4 + 3]! >= 0 || spreads[i * 4]! > 0;
    const rides = spreads[i * 4 + 2]! > 0;
    const powered = spreads[i * 4 + 3]! < 0;
    marks[i] = i | (directed ? DIRECTED : 0) | (rides ? RIDES : 0) | (powered ? POWERED : 0);
  }
  const found = binned(grid, spots, marks);
  const lengths = new Uint16Array(GRID_CELLS);
  for (let i = 0; i < found; i++) lengths[hits[i]! >>> 16]!++;
  const lists = LIGHT_BASE + lit * LIGHT_TEXELS;
  const ends = new Uint32Array(GRID_CELLS);
  let texels = 0;
  for (let cell = 0; cell < GRID_CELLS; cell++) {
    ends[cell] = (lists + texels) * TEXEL_ENTRIES;
    texels += Math.ceil(lengths[cell]! / TEXEL_ENTRIES);
  }
  const words = Math.ceil((lists + texels) / TABLE_WIDTH) * ROW_WORDS;
  const table =
    held && held.buffer.byteLength >= words * 4
      ? new Uint32Array(held.buffer, 0, words)
      : new Uint32Array(words);
  const halves = new Uint16Array(table.buffer, 0, words * 2);
  for (let cell = 0; cell < GRID_CELLS; cell++)
    table[cell] = ((ends[cell]! / TEXEL_ENTRIES - lists) << COUNT_BITS) | lengths[cell]!;
  new Float32Array(table.buffer, 0, words).set(profiles, PROFILE_BASE * 4);
  placeLights(table, lights, lit);
  for (let i = 0; i < found; i++) halves[ends[hits[i]! >>> 16]!++] = hits[i]! & 0xffff;
  return table;
}

export function createLightTable(gl: WebGL2RenderingContext, unit: number) {
  const texture = gl.createTexture();
  let table: Uint32Array<ArrayBuffer> | undefined;
  let rows = 0;
  let listed: { lights: PackedPointLights; spots: Float32Array } | null = null;
  const hold = (held: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, held);
    gl.activeTexture(gl.TEXTURE0);
  };
  const release = () => hold(null);
  const send = (first: number, last: number, from: Uint32Array) => {
    const words = from.subarray(first * ROW_WORDS, last * ROW_WORDS);
    const kind = [gl.RGBA_INTEGER, gl.UNSIGNED_INT] as const;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, TABLE_WIDTH, last - first, ...kind, words);
  };
  return {
    bind: () => hold(texture),
    release,
    write(grid: LightGrid, lights: PackedPointLights, count = lights.count) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (table && listed?.lights === lights && count === lights.count && !strayed(lights, listed.spots)) {
        placeLights(table, lights, count);
        const end = LIGHT_BASE + count * LIGHT_TEXELS;
        send(Math.floor(LIGHT_BASE / TABLE_WIDTH), Math.ceil(end / TABLE_WIDTH), table);
      } else {
        table = lightTable(grid, lights, count, table);
        listed = count === lights.count ? { lights, spots: lights.spots.slice() } : null;
        const used = table.length / ROW_WORDS;
        if (used > rows) {
          rows = used;
          const kind = [gl.RGBA_INTEGER, gl.UNSIGNED_INT] as const;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, TABLE_WIDTH, rows, 0, ...kind, table);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        } else send(0, used, table);
      }
      release();
    },
    drop: () => gl.deleteTexture(texture),
  };
}

export type LightTable = ReturnType<typeof createLightTable>;
