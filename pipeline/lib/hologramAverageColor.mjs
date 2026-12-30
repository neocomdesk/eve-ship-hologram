const HEADER = 128;
const DX10_HEADER = 20;
const FORMATS = { 71: 'bc1', 77: 'bc3', 87: 'bgra', 88: 'bgrx' };
const BLOCK_BYTES = { bc1: 8, bc3: 16 };

function formatOf(bytes) {
  const fourCC = bytes.toString('latin1', 84, 88);
  if (fourCC === 'DXT1') return { format: 'bc1', at: HEADER };
  if (fourCC === 'DXT5') return { format: 'bc3', at: HEADER };
  if (fourCC === 'DX10')
    return { format: FORMATS[bytes.readUInt32LE(HEADER)], at: HEADER + DX10_HEADER };
  const bits = bytes.readUInt32LE(88);
  const red = bytes.readUInt32LE(92);
  const alpha = bytes.readUInt32LE(104);
  if (bytes.readUInt32LE(80) & 0x40 && bits === 32 && red === 0x00ff0000)
    return { format: alpha ? 'bgra' : 'bgrx', at: HEADER };
  return { format: undefined, at: HEADER };
}

const sizeOf = (format, width, height) =>
  format in BLOCK_BYTES
    ? Math.ceil(width / 4) * Math.ceil(height / 4) * BLOCK_BYTES[format]
    : width * height * 4;

const unpack565 = (value) => [
  Math.round((((value >> 11) & 31) * 255) / 31),
  Math.round((((value >> 5) & 63) * 255) / 63),
  Math.round(((value & 31) * 255) / 31),
];

function colorTexel(bytes, at, x, y, opaque) {
  const [first, second] = [bytes.readUInt16LE(at), bytes.readUInt16LE(at + 2)];
  const [a, b] = [unpack565(first), unpack565(second)];
  const code = (bytes[at + 4 + y] >> (2 * x)) & 3;
  const four = opaque || first > second;
  if (code === 0) return [...a, 255];
  if (code === 1) return [...b, 255];
  if (four) {
    const share = code === 2 ? 2 / 3 : 1 / 3;
    return [...a.map((value, i) => Math.round(value * share + b[i] * (1 - share))), 255];
  }
  if (code === 2) return [...a.map((value, i) => Math.floor((value + b[i]) / 2)), 255];
  return [0, 0, 0, 0];
}

function alphaTexel(bytes, at, x, y) {
  const [a, b] = [bytes[at], bytes[at + 1]];
  const code = Number((bytes.readBigUInt64LE(at) >> BigInt(16 + 3 * (y * 4 + x))) & 7n);
  if (code === 0) return a;
  if (code === 1) return b;
  if (a > b) return Math.round(((8 - code) * a + (code - 1) * b) / 7);
  if (code > 5) return code === 6 ? 0 : 255;
  return Math.round(((6 - code) * a + (code - 1) * b) / 5);
}

function texel(bytes, format, at, width, x, y) {
  if (!(format in BLOCK_BYTES)) {
    const [b, g, r, a] = bytes.subarray(at + (y * width + x) * 4, at + (y * width + x) * 4 + 4);
    return [r, g, b, format === 'bgrx' ? 255 : a];
  }
  const block =
    at + (Math.floor(y / 4) * Math.ceil(width / 4) + Math.floor(x / 4)) * BLOCK_BYTES[format];
  if (format === 'bc1') return colorTexel(bytes, block, x % 4, y % 4, false);
  const [r, g, b] = colorTexel(bytes, block + 8, x % 4, y % 4, true);
  return [r, g, b, alphaTexel(bytes, block, x % 4, y % 4)];
}

function sampled(length) {
  const step = Math.min(length, Math.max(1, Math.floor(Math.sqrt(length))));
  const offset = Math.floor((length % step) / 2) || Math.floor(step / 2);
  return Array.from({ length: Math.floor(length / step + 0.5) }, (_, i) => i * step + offset);
}

export function averageColor(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'DDS ') return [0, 0, 0, 0];
  const { format, at: start } = formatOf(bytes);
  if (!format) return [0, 0, 0, 0];
  let [height, width] = [bytes.readUInt32LE(12), bytes.readUInt32LE(16)];
  let at = start;
  for (let level = 1; level < (bytes.readUInt32LE(28) || 1); level++) {
    at += sizeOf(format, width, height);
    [width, height] = [Math.max(1, width >> 1), Math.max(1, height >> 1)];
  }
  const [columns, rows] = [sampled(width), sampled(height)];
  const sum = [0, 0, 0, 0];
  for (const x of columns)
    for (const y of rows)
      if (x < width && y < height)
        texel(bytes, format, at, width, x, y).forEach((value, i) => (sum[i] += value));
  return sum.map((value) => value / (columns.length * rows.length) / 255);
}

export function rowLevels(bytes) {
  const { format, at } = formatOf(bytes);
  if (!format) return null;
  const [height, width] = [bytes.readUInt32LE(12), bytes.readUInt32LE(16)];
  const columns = sampled(width);
  return Array.from({ length: height }, (_, y) => {
    const lit = columns.map((x) => Math.max(...texel(bytes, format, at, width, x, y).slice(0, 3)));
    return lit.reduce((sum, value) => sum + value, 0) / columns.length / 255;
  });
}
