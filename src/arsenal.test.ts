import { describe, expect, it, vi } from 'vitest';
import { createArsenal } from './arsenal.ts';
import type { Arms } from './modules.ts';
import { gun, upright } from './testGuns.ts';
import type { LoadedTurret } from './turretLoad.ts';
import { packMounts } from './turrets.ts';

const gl = new Proxy({}, { get: () => () => ({}) }) as unknown as WebGL2RenderingContext;
const hull = {
  vertexData: new Float32Array(24),
  indices: Uint32Array.of(0, 1, 2),
  centre: [0, 0, 0],
  size: 2,
  radius: 3,
};

function armed() {
  const aim = vi.fn();
  const arsenal = createArsenal(gl, hull, { arm: vi.fn(), aim }, () => {
    throw new Error('no beam here');
  });
  const turret = { mesh: { vertices: 4 } } as LoadedTurret;
  const mounts = packMounts([[0, 0, ...upright(0).matrix]], [0]);
  arsenal.place([{ turret, mounts }]);
  arsenal.want(new Set([0]));
  arsenal.arm(turret, { weapon: gun(), maps: [] } as Arms);
  let seconds = 0;
  const run = (length: number) => {
    for (let spent = 0; spent < length; spent += 0.1)
      arsenal.advance(0.1, true, null, 0, (seconds += 0.1));
  };
  return { arsenal, aim, run };
}

describe('createArsenal', () => {
  it('hands the turrets back at once when stowed, for a warp without animation', () => {
    const { arsenal, aim, run } = armed();
    run(1.5);
    expect(aim).toHaveBeenLastCalledWith(expect.any(Map));
    arsenal.stow();
    expect(aim).toHaveBeenLastCalledWith(null);
    expect(arsenal.busy).toBe(false);
  });
});
