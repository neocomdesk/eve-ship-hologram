export const POSITION_STEPS = 65_535;
export const NORMAL_STEPS = 255;
export const UV_STEPS = 1024;
export const VERTEX_COLUMNS = 4;
export const VALUE_BYTES = 3;
const STRIDE = 8;

export interface HullHeader {
  centre: number[];
  size: number;
  radius: number;
  origin: number[];
  step: number;
  positions: number;
  vertices: number;
  parts: { triangles: number }[];
}

export interface Hull extends HullHeader {
  vertexData: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
}

export function unpackHull(data: ArrayBuffer): Hull {
  const bytes = new Uint8Array(data);
  const headerEnd = 4 + new DataView(data).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, headerEnd))) as HullHeader;
  const plane = (bytes.length - headerEnd) / VALUE_BYTES;
  let read = headerEnd;
  const next = () => {
    const value = bytes[read]! | (bytes[read + plane]! << 8) | (bytes[read + 2 * plane]! << 16);
    read++;
    return value;
  };
  const references = (length: number) => {
    const out = new Uint32Array(length);
    let seen = 0;
    for (let i = 0; i < length; i++) {
      const back = next();
      out[i] = back === 0 ? seen++ : seen - back;
    }
    return out;
  };
  const column = (length: number) => {
    const out = new Int32Array(length);
    let value = 0;
    for (let i = 0; i < length; i++) {
      const difference = next();
      value += difference & 1 ? -(difference + 1) / 2 : difference / 2;
      out[i] = value;
    }
    return out;
  };

  const indices = references(header.parts.reduce((sum, { triangles }) => sum + triangles * 3, 0));
  const positionOf = references(header.vertices);
  const positions = header.origin.map(() => column(header.positions));
  const [normalX, normalY, u, v] = Array.from({ length: VERTEX_COLUMNS }, () =>
    column(header.vertices)
  ) as [Int32Array, Int32Array, Int32Array, Int32Array];

  const vertexData = new Float32Array(header.vertices * STRIDE);
  const [originX, originY, originZ] = header.origin as [number, number, number];
  const [positionsX, positionsY, positionsZ] = positions as [Int32Array, Int32Array, Int32Array];
  const { step } = header;
  const normal = [0, 0, 0];
  for (let i = 0, at = 0; i < header.vertices; i++, at += STRIDE) {
    const position = positionOf[i]!;
    vertexData[at] = originX + positionsX[position]! * step;
    vertexData[at + 1] = originY + positionsY[position]! * step;
    vertexData[at + 2] = originZ + positionsZ[position]! * step;
    unfold(normalX[i]!, normalY[i]!, normal);
    vertexData[at + 3] = normal[0]!;
    vertexData[at + 4] = normal[1]!;
    vertexData[at + 5] = normal[2]!;
    vertexData[at + 6] = u[i]! / UV_STEPS;
    vertexData[at + 7] = v[i]! / UV_STEPS;
  }
  return { ...header, vertexData, indices };
}

export function heightSpan({ vertexData, centre, size }: Hull): [low: number, high: number] {
  let low = Infinity;
  let high = -Infinity;
  for (let at = 1; at < vertexData.length; at += STRIDE) {
    low = Math.min(low, vertexData[at]!);
    high = Math.max(high, vertexData[at]!);
  }
  return low < high ? [(low - centre[1]!) / size, (high - centre[1]!) / size] : [-1, 1];
}

function unfold(column: number, row: number, out: number[]): void {
  const x = (column / NORMAL_STEPS) * 2 - 1;
  const y = (row / NORMAL_STEPS) * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z >= 0) {
    out[0] = x;
    out[1] = y;
  } else {
    out[0] = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
    out[1] = (1 - Math.abs(x)) * (y < 0 ? -1 : 1);
  }
  out[2] = z;
}
