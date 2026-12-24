const SEAMS = [
  [0, 'L', 4, 'R', false],
  [0, 'R', 5, 'L', false],
  [0, 'T', 2, 'R', true],
  [0, 'B', 3, 'R', false],
  [1, 'L', 5, 'R', false],
  [1, 'R', 4, 'L', false],
  [1, 'T', 2, 'L', false],
  [1, 'B', 3, 'L', true],
  [2, 'T', 5, 'T', true],
  [2, 'B', 4, 'T', false],
  [3, 'T', 4, 'B', false],
  [3, 'B', 5, 'B', true],
];
const PASSES = 3;
const CHANNELS = 3;

const offset = (size, side, along, depth) => {
  const far = size - 1 - depth;
  const [x, y] = {
    L: [depth, along],
    R: [far, along],
    T: [along, depth],
    B: [along, far],
  }[side];
  return (y * size + x) * CHANNELS;
};

function smoothed(values, radius) {
  const sums = [0];
  for (const value of values) sums.push(sums[sums.length - 1] + value);
  return values.map((_, i) => {
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length, i + radius + 1);
    return (sums[to] - sums[from]) / (to - from);
  });
}

export function levelSeams(faces, size) {
  const reach = Math.max(1, Math.round(size / 8));
  const radius = Math.round(size / 64);
  const light = faces.map((face) => Float32Array.from(face));
  for (let pass = 0; pass < PASSES; pass++) {
    for (const [one, oneSide, two, twoSide, reversed] of SEAMS) {
      const across = (along) => (reversed ? size - 1 - along : along);
      for (let channel = 0; channel < CHANNELS; channel++) {
        const step = smoothed(
          Array.from(
            { length: size },
            (_, along) =>
              light[one][offset(size, oneSide, along, 0) + channel] -
              light[two][offset(size, twoSide, across(along), 0) + channel]
          ),
          radius
        );
        for (let along = 0; along < size; along++) {
          for (let depth = 0; depth < reach; depth++) {
            const near = depth / reach;
            const share = (step[along] / 2) * (1 - near * near * (3 - 2 * near));
            light[one][offset(size, oneSide, along, depth) + channel] -= share;
            light[two][offset(size, twoSide, across(along), depth) + channel] += share;
          }
        }
      }
    }
  }
  return light.map((face) => Buffer.from(Uint8ClampedArray.from(face).buffer));
}
