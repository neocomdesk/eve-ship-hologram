import type { Weapon } from './weapon.ts';

const still = (bones: number[][]) => ({
  duration: 1,
  steps: 10,
  tracks: bones.map(([x, y, z]) => [[[0, 0, 0, 0, 1]], [[0, x!, y!, z!]]] as [number[][], number[][]]),
});
const PLACES = [
  [0, 1, 0],
  [0, 1, 0],
  [0, 0, 2],
  [0, 0, 2],
];

export const gun = (change: Partial<Weapon> = {}): Weapon => ({
  aim: { height: 1, pitch: [1, 0, 0, 90], arms: [[1, 0], [1, 0], [1, 0]] },
  tracking: 1,
  random: false,
  cycle: [1, 1],
  look: {
    kind: 'laser',
    loops: false,
    maps: ['cloud', 'falloff', 'noise'],
    stretches: [
      {
        delay: 0,
        quads: 4,
        constants: [[0, 0, 0, 0], [1, 1, 0, 0], [1, 1, 1, 1], [1, 1, 1, 1], [0, 0, 0, 0], [1, 1, 1, 1]],
        curves: [{ to: 0, column: 0, scale: 5, keys: [[[0, 1, 0, 0, 1], [1.5, 0, 0, 0, 1]]] }],
      },
    ],
  },
  rig: {
    bones: [
      [-1, 1, 1],
      [0, 3, 1],
      [1, 0, 1],
      [1, 0, 1],
    ],
    parts: [
      [0, 0, 0, 0, 1, 0, -1, 0],
      [1, 0, 0, 0, 1, 0, -2, 0],
    ],
    vertices: [1, 2, 2, 2],
    muzzles: [2, 3],
    active: still(PLACES),
    fires: [still(PLACES)],
  },
  ...change,
});

export const upright = (x: number, y = 0, z = 0) => ({
  matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  part: 0,
});
export const hanging = (x: number, y = 0, z = 0) => ({
  matrix: [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, x, y, z, 1],
  part: 0,
});
