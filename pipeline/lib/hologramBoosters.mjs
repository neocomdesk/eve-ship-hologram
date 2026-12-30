import { BlackReader } from './hologramBlack.mjs';
import { round4 } from './hologramSkins.mjs';
import { BOOSTER_FLOATS, MAX_BOOSTERS } from '../../src/boosters.ts';

export { BOOSTER_FLOATS, MAX_BOOSTERS };

export const BOOSTER_SPRITE = 'res:/texture/particle/whitesharp.dds';
export const GLOW_NOISE = 'res:/texture/global/noise.dds';
export const FLAME_NOISE = 'res:/texture/global/noise32cube_volume.dds';

const raceMembers = {
  name: 'string',
  booster: 'object',
  glowColor: 4,
  warpGlowColor: 4,
  glowScale: 'float',
  haloColor: 4,
  warpHalpColor: 4,
  haloScaleX: 'float',
  haloScaleY: 'float',
  symHaloScale: 'float',
  trailColor: 4,
  trailSize: 4,
  shape0: 'object',
  shape1: 'object',
  warpShape0: 'object',
  warpShape1: 'object',
  noiseFunction: 'float',
  noiseSpeed: 'float',
  noiseAmplitureStart: 4,
  noiseAmplitureEnd: 4,
  noiseFrequency: 4,
  color: 4,
  scale: 4,
  shapeAtlasResPath: 'string',
  gradient0ResPath: 'string',
  gradient1ResPath: 'string',
  shapeAtlasHeight: 'uint',
  shapeAtlasCount: 'uint',
  lightOffset: 'float',
  lightRadius: 'float',
  lightWarpRadius: 'float',
  lightFlickerAmplitude: 'float',
  lightFlickerFrequency: 'float',
  lightColor: 4,
  lightWarpColor: 4,
  damage: 'skip',
};

export function raceBooster(bytes) {
  const race = new BlackReader(bytes, {
    membersOf: (name) => (name.startsWith('EveSOFData') ? raceMembers : undefined),
  }).object();
  return race?.booster;
}

const vector = (value, fallback) => (value ?? fallback).map(round4);
const NOTHING = [0, 0, 0, 0];
const triple = (value) => vector(value?.slice(0, 3), [0, 0, 0]);

const closeShape = (rest = {}, warp = {}) => ({
  colors: [...vector(rest.color, NOTHING), ...vector(warp.color, NOTHING)],
  speeds: [round4(rest.noiseSpeed ?? 0), round4(warp.noiseSpeed ?? 0)],
  starts: [...triple(rest.noiseAmplitureStart), ...triple(warp.noiseAmplitureStart)],
  ends: [...triple(rest.noiseAmplitureEnd), ...triple(warp.noiseAmplitureEnd)],
});

const closeLook = (booster) => ({
  gradient: booster.gradient1ResPath,
  frequencies: [
    ...triple(booster.shape0?.noiseFrequency),
    ...triple(booster.warpShape0?.noiseFrequency),
  ],
  shapes: [
    closeShape(booster.shape0, booster.warpShape0),
    closeShape(booster.shape1, booster.warpShape1),
  ],
});

export function boosterLook(booster) {
  if (!booster?.shapeAtlasResPath || !booster.gradient0ResPath) return null;
  const shape = booster.shape0 ?? {};
  const warp = booster.warpShape0 ?? {};
  return {
    glowScale: round4(booster.glowScale ?? 1),
    symHaloScale: round4(booster.symHaloScale ?? 1),
    haloScale: [round4(booster.haloScaleX ?? 1), round4(booster.haloScaleY ?? 1)],
    glowColor: vector(booster.glowColor, [0, 0, 0, 0]),
    warpGlowColor: vector(booster.warpGlowColor, [0, 0, 0, 0]),
    haloColor: vector(booster.haloColor, [0, 0, 0, 0]),
    warpHaloColor: vector(booster.warpHalpColor, [0, 0, 0, 0]),
    color: vector(shape.color, [0, 0, 0, 0]),
    warpColor: vector(warp.color, [0, 0, 0, 0]),
    noise: [round4(shape.noiseFrequency?.[2] ?? 0), round4(shape.noiseSpeed ?? 0)],
    warpNoise: [round4(warp.noiseFrequency?.[2] ?? 0), round4(warp.noiseSpeed ?? 0)],
    scale: vector(booster.scale?.slice(0, 3), [1, 1, 1]),
    atlas: [booster.shapeAtlasHeight ?? 0, booster.shapeAtlasCount ?? 0],
    shape: booster.shapeAtlasResPath,
    gradient: booster.gradient0ResPath,
    ...(booster.lightRadius > 0
      ? {
          lamp: {
            offset: round4(booster.lightOffset ?? 0),
            radius: round4(booster.lightRadius),
            color: triple(booster.lightColor),
          },
        }
      : {}),
    ...(booster.gradient1ResPath ? { close: closeLook(booster) } : {}),
  };
}

const engineOf = (engines, [x, y, z]) => {
  let found = -1;
  let nearest = Infinity;
  engines.forEach(([ex, ey, ez, radius], i) => {
    const across = Math.hypot(ex - x, ey - y);
    const away = Math.hypot(across, ez - z);
    if (across <= radius && away < nearest) {
      nearest = away;
      found = i;
    }
  });
  return found;
};

const placedBoosters = (items) =>
  (items ?? []).filter((item) => item?.transform?.length === 16).slice(0, MAX_BOOSTERS);

export const closeCells = (items) =>
  placedBoosters(items).map(({ atlasIndex1 = 0 }) => atlasIndex1);

export const lampScales = (items) =>
  placedBoosters(items).map(({ lightScale }) => round4(lightScale?.[0] ?? 1));

export function boosterRows(items, centre, size, engines) {
  return placedBoosters(items).map(({ transform: t, atlasIndex0 = 0 }) => {
    const position = [0, 1, 2].map((axis) => round4((t[12 + axis] - centre[axis]) / size));
    const axes = [0, 4, 8].flatMap((row) => [0, 1, 2].map((i) => round4(t[row + i] / size)));
    return [...position, ...axes, atlasIndex0, engineOf(engines, position)];
  });
}

export function boosterTextures(looks, sprite) {
  return [
    ...new Set([
      sprite,
      ...Object.values(looks).flatMap(({ shape, gradient, close }) => [
        shape,
        gradient,
        ...(close ? [close.gradient] : []),
      ]),
    ]),
  ];
}

export function boosterEntries({ looks, sprite, files, glow, flame, closeNoise }) {
  if (!files.has(sprite))
    return {
      boosterLooks: null,
      problems: ['the booster sprite could not be converted, so every hull keeps the old engine glow'],
    };
  const races = {};
  const problems = [];
  for (const [race, { close, ...look }] of Object.entries(looks)) {
    if (files.has(look.shape) && files.has(look.gradient)) {
      races[race] = { ...look, shape: files.get(look.shape), gradient: files.get(look.gradient) };
      if (close && closeNoise && files.has(close.gradient))
        races[race].close = { ...close, gradient: files.get(close.gradient) };
      else if (close) problems.push(`booster race ${race}: a file of its close flame is missing, so it keeps the far one`);
    } else
      problems.push(
        `booster race ${race}: its flame maps could not be converted, so it keeps the old engine glow`
      );
  }
  return {
    boosterLooks: {
      sprite: files.get(sprite),
      glowNoise: glow,
      flameNoise: flame,
      ...(closeNoise ? { closeNoise } : {}),
      races,
    },
    problems,
  };
}

const DDS_HEADER = 128;
const dimensions = (bytes) => ({
  height: bytes.readUInt32LE(12),
  width: bytes.readUInt32LE(16),
  depth: Math.max(bytes.readUInt32LE(24), 1),
  stride: bytes.readUInt32LE(88) / 8,
});
const byteAt = (bytes, { width, height, stride }, x, y, z, channel) =>
  bytes[DDS_HEADER + ((z * height + y) * width + x) * stride + channel];

export function glowNoise(bytes) {
  const size = dimensions(bytes);
  const red = 2;
  return Array.from({ length: size.width }, (_, x) =>
    round4(
      (byteAt(bytes, size, x, 0, 0, red) + byteAt(bytes, size, x, size.height - 1, 0, red)) / 2 / 255
    )
  );
}

export function flameNoise(bytes) {
  const size = dimensions(bytes);
  const corners = [
    [0, 0],
    [size.width - 1, 0],
    [0, size.height - 1],
    [size.width - 1, size.height - 1],
  ];
  return Array.from({ length: size.depth }, (_, z) =>
    [2, 1, 0].map((channel) =>
      round4(
        corners.reduce((sum, [x, y]) => sum + byteAt(bytes, size, x, y, z, channel), 0) / 4 / 255
      )
    )
  ).flat();
}
