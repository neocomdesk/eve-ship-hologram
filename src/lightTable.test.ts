import { describe, expect, it } from 'vitest';
import {
  createLightTable,
  DIRECTED,
  GRID_CELLS,
  gridOver,
  LIGHT_BASE,
  lightTable,
  PROFILE_BASE,
  RIDER_SLACK,
  POWERED,
  RIDES,
  strayed,
  TABLE_WIDTH,
} from './lightTable.ts';
import { ENGINE_LAMP, MOST_ENGINE_GAIN, packPointLights, PROFILE_SAMPLES, type PackedPointLights } from './pointLights.ts';

const box = { low: [-0.3, -0.2, -1], high: [0.3, 0.2, 1] };

function random(seed: number) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function read(table: Uint32Array, lights: PackedPointLights, point: number[], grid = gridOver(box)) {
  const cell = point.map((value, axis) =>
    Math.min(
      grid.cells[axis]! - 1,
      Math.max(0, Math.floor((value - grid.low[axis]!) * grid.scale[axis]!))
    )
  );
  const head = table[cell[0]! + grid.cells[0]! * (cell[1]! + grid.cells[1]! * cell[2]!)]!;
  const base = LIGHT_BASE + lights.count * 4 + (head >>> 12);
  const halves = new Uint16Array(table.buffer, table.byteOffset, table.length * 2);
  return [...halves.subarray(base * 8, base * 8 + (head & 4095))];
}

const slots = (entries: number[]) => entries.map((entry) => entry & (POWERED - 1));

const reaching = ({ spots, count }: PackedPointLights, point: number[]) =>
  Array.from({ length: count }, (_, i) => i).filter(
    (i) =>
      Math.hypot(...point.map((value, axis) => value - spots[i * 4 + axis]!)) < spots[i * 4 + 3]!
  );

import { BOOSTER_ALWAYS_ON, BOOSTER_WARP } from './shaders.ts';

describe('gridOver', () => {
  it('spends its cells along the hull, as near to cubes as they come', () => {
    const { cells } = gridOver(box);
    expect(cells[0]! * cells[1]! * cells[2]!).toBeLessThanOrEqual(GRID_CELLS);
    expect(cells[2]!).toBeGreaterThan(cells[0]!);
    expect(cells[0]!).toBeGreaterThan(cells[1]!);
  });

  it('keeps at least one cell and finite scales for a flat or empty box', () => {
    for (const flat of [
      { low: [0, 0, 0], high: [1, 0, 0] },
      { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] },
    ]) {
      const { cells, low, scale } = gridOver(flat);
      expect(cells.every((count) => count >= 1)).toBe(true);
      expect([...low, ...scale].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('lightTable', () => {
  const next = random(7);
  const between = (low: number, high: number) => low + next() * (high - low);
  const many = packPointLights(
    Array.from({ length: 700 }, (_, i) => [
      ...[0, 1, 2].map((axis) => between(box.low[axis]! * 1.3, box.high[axis]! * 1.3)),
      i % 50 === 0 ? between(0.5, 3) : between(0.005, 0.1),
      1,
      1,
      1,
    ]).flat()
  );
  const grid = gridOver(box);
  const table = lightTable(grid, many, many.count);

  it('lists every light that reaches a point in its cell, on and off the grid, in the order they came', () => {
    expect(many.count).toBe(700);
    let most = 0;
    for (let i = 0; i < 4000; i++) {
      const point = [0, 1, 2].map((axis) => between(box.low[axis]! * 1.5, box.high[axis]! * 1.5));
      const listed = slots(read(table, many, point));
      expect(listed).toEqual(expect.arrayContaining(reaching(many, point)));
      expect(listed).toEqual(listed.toSorted((a, b) => a - b));
      most = Math.max(most, listed.length);
    }
    expect(most).toBeLessThan(120);
  });

  it('lists a light on the edge between two cells in both, for a card that rounds either way', () => {
    const [x, y, z] = [1, 2, 3].map((step, axis) => grid.low[axis]! + step / grid.scale[axis]!);
    const one = packPointLights([x! - 0.01, y! + 1e-3, z! + 1e-3, 0.01, 1, 1, 1]);
    const lit = lightTable(grid, one, 1);
    for (const side of [-1e-7, 1e-7])
      expect(read(lit, one, [x! + side, y! + 1e-3, z! + 1e-3])).toEqual([0]);
  });

  it('holds each light as its reach, colour, aim and cone, and the light profiles', () => {
    const lights = packPointLights([0, 0, 0, 1, 2, 3, 4], {
      aims: [0, 0, 1, 0],
      profiles: [Array<number>(PROFILE_SAMPLES).fill(0.5)],
    });
    const floats = new Float32Array(lightTable(grid, lights, 1).buffer);
    expect([...floats.subarray(LIGHT_BASE * 4, LIGHT_BASE * 4 + 16)]).toEqual([
      0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 1, 0, 0, 0, 0, 0,
    ]);
    expect(floats[PROFILE_BASE * 4]).toBe(0.5);
  });

  it('marks in the list what a light needs read: an aim or cone, and a part it rides', () => {
    const spot = [0, 0, 0, 3, 1, 1, 1, 0, 0, 1, 0.5, 0.9];
    const lights = packPointLights([0, 0, 0, 3, 5, 5, 5], null, spot, [...spot, 2]);
    expect(read(lightTable(grid, lights, 3), lights, [0, 0, 0])).toEqual([
      0,
      1 | DIRECTED,
      2 | DIRECTED | RIDES,
    ]);
  });

  it('is whole rows of the texture, and is filled again in place when it fits', () => {
    expect(table.length % (TABLE_WIDTH * 4)).toBe(0);
    const one = packPointLights([0, 0, 0, 1, 1, 1, 1]);
    const held = table.slice();
    const again = lightTable(grid, one, 1, held);
    expect(again.buffer).toBe(held.buffer);
    expect(read(again, one, [0, 0, 0])).toEqual([0]);
    const cells = grid.cells[0]! * grid.cells[1]! * grid.cells[2]!;
    expect(again.subarray(0, cells)).toEqual(lightTable(grid, one, 1).subarray(0, cells));
  });

  it('still lists a light that rides a part for as long as it has not strayed from where it was listed', () => {
    const rider = [0.1, 0.05, 0.2, 0.06, 1, 1, 1, 0, 0, 1, 0, 0, 1];
    const lights = packPointLights(null, null, null, rider);
    const listed = lights.spots.slice();
    const held = lightTable(grid, lights, 1);
    for (let i = 0; i < 500; i++) {
      const moved = [0, 1, 2].map((axis) => listed[axis]! + between(-0.02, 0.02));
      lights.spots.set(moved);
      if (strayed(lights, listed)) continue;
      const point = moved.map((value) => value + between(-0.035, 0.035));
      if (reaching(lights, point).length > 0) expect(slots(read(held, lights, point))).toEqual([0]);
    }
    lights.spots[0] = listed[0]! + RIDER_SLACK;
    expect(strayed(lights, listed)).toBe(true);
  });

  it('lists an engine light as far as it reaches at full burn', () => {
    const lamp = [0, 0, 0, 0.1, 1, 1, 1];
    const lights = packPointLights(null, null, null, null, null, lamp, { extra: [ENGINE_LAMP] });
    const table = lightTable(grid, lights, 1);
    expect(slots(read(table, lights, [0.35, 0, 0]))).toEqual([0]);
    expect(MOST_ENGINE_GAIN).toBe(BOOSTER_WARP / BOOSTER_ALWAYS_ON);
  });
});

describe('createLightTable', () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) =>
      name.toUpperCase() === name ? name : (...args: unknown[]) => calls.push({ name, args }),
  }) as unknown as WebGL2RenderingContext;
  const sent = () => calls.splice(0).filter(({ name }) => /^tex(Sub)?Image2D$/.test(name));
  const whole = ([{ name, args }] = sent() as [(typeof calls)[0]]) =>
    name === 'texImage2D' || args[3] === 0;
  const rider = [0, 0, 0, 0.1, 1, 1, 1, 0, 0, 1, 0, 0, 1];
  const lights = packPointLights(null, null, null, rider);
  const table = createLightTable(gl, 1);

  it('sends the whole table once, and then only the lights until one strays', () => {
    table.write(gridOver(box), lights);
    expect(sent().map(({ name }) => name)).toEqual(['texImage2D']);
    lights.spots[0] = 0.01;
    table.write(gridOver(box), lights);
    const [patch, ...more] = sent();
    expect(more).toEqual([]);
    expect(patch).toMatchObject({ name: 'texSubImage2D' });
    const row = Math.floor(LIGHT_BASE / TABLE_WIDTH);
    expect(patch!.args.slice(3, 6)).toEqual([row, TABLE_WIDTH, 1]);
    const floats = new Float32Array((patch!.args.at(-1) as Uint32Array).slice().buffer);
    expect(floats[(LIGHT_BASE % TABLE_WIDTH) * 4]).toBeCloseTo(0.01, 6);
    lights.spots[0] = 0.1;
    table.write(gridOver(box), lights);
    expect(whole()).toBe(true);
  });

  it('lists again for lights added as it plays, which move as they like', () => {
    lights.spots.set([0, 0, 0, 1], 4);
    lights.hues.set([1, 1, 1], 4);
    for (let i = 0; i < 2; i++) {
      table.write(gridOver(box), lights, 2);
      expect(whole()).toBe(true);
    }
    table.write(gridOver(box), lights);
    expect(whole()).toBe(true);
  });

  it('leaves its unit free for layers that read it as plain light', () => {
    const last = () => calls.splice(0).findLast(({ name }) => name === 'bindTexture')?.args[1];
    table.write(gridOver(box), lights);
    expect(last()).toBeNull();
    table.bind();
    table.release();
    expect(last()).toBeNull();
  });
});
