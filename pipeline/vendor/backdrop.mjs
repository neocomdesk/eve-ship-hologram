import { decodeBlock } from './bc6h.mjs';

export const NEBULA_FILE = 'res:/dx9/scene/fitting/fitting_cube.dds';
export const STUDIO_FILE = 'res:/dx9/scene/fitting/previewturrets_cube.dds';
export const GRID_FILE = 'res:/texture/sprite/grid.dds';
export const NEBULA_SIZE = 1024;
export const SKY_SIZE = 2048;
export const SKIES = {
  amarr: 'res:/dx9/scene/universe/a03_cube.dds',
  caldari: 'res:/dx9/scene/universe/c03_cube.dds',
  gallente: 'res:/dx9/scene/universe/g04_cube.dds',
  minmatar: 'res:/dx9/scene/universe/m01_cube.dds',
  jove: 'res:/dx9/scene/universe/j01_cube.dds',
};
export const NEBULA_FACE_SIZE = 384;
export const STUDIO_FACE_SIZE = 256;
export const GRID_SIZE = 32;
const NEBULA_FACES = 6;
const DX10_HEADER = 148;
const DDS_HEADER = 128;
const SHOULDER = 4.5;

function exposeLight(light) {
  const exposed = 1.5 * light;
  const srgb = exposed < 0.0031308 ? exposed * 12.92 : 1.055 * exposed ** (1 / 2.4) - 0.055;
  return Math.round(255 * (1 - Math.exp(-(srgb ** SHOULDER))) ** (1 / SHOULDER));
}

function nebulaFace(blocks, size) {
  const pixels = Buffer.alloc(size ** 2 * 3);
  const exposed = new Map();
  const expose = (light) => {
    let value = exposed.get(light);
    if (value === undefined) {
      value = exposeLight(light);
      exposed.set(light, value);
    }
    return value;
  };
  let offset = 0;
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4, offset += 16) {
      decodeBlock(blocks.subarray(offset, offset + 16)).forEach((pixel, i) => {
        pixel.forEach((light, channel) => {
          pixels[((y + (i >> 2)) * size + x + (i % 4)) * 3 + channel] = expose(light);
        });
      });
    }
  }
  return pixels;
}

export function nebulaFaces(dds, size = NEBULA_SIZE) {
  return Array.from({ length: NEBULA_FACES }, (_, face) =>
    nebulaFace(dds.subarray(DX10_HEADER + face * size ** 2), size)
  );
}

export function gridPixels(dds) {
  const offset = DDS_HEADER + (GRID_SIZE * 2) ** 2 * 2;
  return Buffer.from(Array.from({ length: GRID_SIZE ** 2 }, (_, i) => dds[offset + i * 2]));
}
