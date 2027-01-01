import { heightSpan } from './hull.ts';
import type { Eye } from './camera.ts';
import { createLightBuffer, createProgram, createTexture, type Program } from './gl.ts';
import type { ShownHull } from './floatingPieces.ts';
import type { Files } from './load.ts';
import { screenShape } from './screenShape.ts';
import { finishShaders, gridShaders, hullShaders, nebulaShaders } from './shaders.ts';

const BEHIND = 0.15;
const GRID_CELL = 182;
const GRID_DEPTH = 0.91;
const BACKDROP_FADE_SECONDS = 0.35;
const NEBULA_FACES = 6;
export const GHOST_SHADERS = [nebulaShaders, hullShaders, gridShaders, finishShaders] as const;

interface Backdrop {
  sky: WebGLTexture | null;
  clear: boolean;
}

export interface KeptSky {
  nebula: WebGLTexture;
  ready: boolean;
  backdrop: Backdrop;
  padding: number;
}

function blankCube(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
  const black = new Uint8Array([0, 0, 0, 255]);
  for (let i = 0; i < NEBULA_FACES; i++)
    gl.texImage2D(
      gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      black
    );
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  return texture;
}

export function createGhost(
  gl: WebGL2RenderingContext,
  { hull, normalMaps, grid }: Files,
  clear: boolean,
  sky: KeptSky | null = null
) {
  const programs = {
    nebula: createProgram(gl, nebulaShaders),
    hull: createProgram(gl, hullShaders),
    grid: createProgram(gl, gridShaders),
    finish: createProgram(gl, finishShaders),
  };
  const light = createLightBuffer(gl);
  const textures = {
    nebula: sky?.nebula ?? blankCube(gl),
    normalMaps: normalMaps.map((image) => createTexture(gl, [image])),
    grid: createTexture(gl, [grid]),
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, hull.vertexData, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hull.indices, gl.STATIC_DRAW);
  [3, 3, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
  });
  const lowest = (hull.origin[1]! - hull.centre[1]!) / hull.size;
  const cell = GRID_CELL / hull.size;
  gl.useProgram(programs.hull.program);
  gl.uniform3fv(programs.hull.uniform('centre'), hull.centre);
  gl.uniform1f(programs.hull.uniform('size'), hull.size);
  gl.useProgram(programs.grid.program);
  gl.uniform1f(programs.grid.uniform('height'), Math.min(-Math.max(GRID_DEPTH, cell / 2), lowest));
  gl.uniform1f(programs.grid.uniform('cell'), cell);
  gl.useProgram(programs.finish.program);
  gl.uniform1i(programs.finish.uniform('mean'), 1);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.depthFunc(gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  let pieces: ShownHull = hull;
  let partTriangles = pieces.parts.map(({ triangles }) => triangles);
  let triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
  let backdrop: Backdrop = sky?.backdrop ?? { sky: null, clear };
  let backdropBefore: Backdrop | null = null;
  let backdropFadeStart: number | null = null;
  let skyReady = sky?.ready ?? false;
  let padding = sky?.padding ?? 0;
  const backdropMixAt = (seconds: number) => {
    if (backdropBefore === null) return 1;
    backdropFadeStart ??= seconds;
    const raw = Math.min(1, (seconds - backdropFadeStart) / BACKDROP_FADE_SECONDS);
    return raw * raw * (3 - 2 * raw);
  };
  const dropSky = (old: Backdrop | null) => {
    if (old?.sky) gl.deleteTexture(old.sky);
  };
  const select =
    ({ position, view, lens }: Eye) =>
    ({ program, uniform }: Program) => {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.useProgram(program);
      gl.uniform3fv(uniform('eye'), position);
      gl.uniformMatrix3fv(uniform('view'), false, view);
      const [across, up] = screenShape(width, height, padding);
      gl.uniform2f(uniform('screenShape'), across * lens, up * lens);
      gl.uniform1f(uniform('lens'), lens);
    };
  const drawLight = ({ program }: Program) => {
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, light.texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };
  const drawHull = (strength: number) => {
    gl.uniform1f(programs.hull.uniform('strength'), strength);
    let first = 0;
    partTriangles.forEach((triangles, i) => {
      gl.bindTexture(gl.TEXTURE_2D, textures.normalMaps[i]!);
      gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, first * 12);
      first += triangles;
    });
  };
  const ground = (
    on: (program: Program) => void,
    seconds: number,
    space: number,
    solid: boolean
  ) => {
    light.bind();
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    const backdropMix = backdropMixAt(seconds);
    const backdrops: [Backdrop, number][] =
      backdropBefore === null
        ? [[backdrop, 1]]
        : [
            [backdropBefore, 1 - backdropMix],
            [backdrop, backdropMix],
          ];
    let backdropWeight = 0;
    for (const [shown, weight] of backdrops) {
      if (shown.clear || weight <= 0 || (shown.sky === null && !skyReady)) continue;
      backdropWeight += weight;
      on(programs.nebula);
      gl.uniform2f(
        programs.nebula.uniform('screenShape'),
        ...screenShape(gl.drawingBufferWidth, gl.drawingBufferHeight, padding)
      );
      gl.uniform1f(programs.nebula.uniform('space'), space);
      gl.uniform1f(programs.nebula.uniform('weight'), weight);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, shown.sky ?? textures.nebula);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
    }
    gl.enable(gl.CULL_FACE);
    if (solid) {
      on(programs.hull);
      drawHull(BEHIND);
      gl.depthMask(true);
      drawHull(0);
      drawHull(1 - BEHIND);
    }
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    if (backdropWeight > 0) {
      on(programs.grid);
      gl.uniform1f(programs.grid.uniform('space'), space);
      gl.uniform1f(programs.grid.uniform('weight'), backdropWeight);
      gl.bindTexture(gl.TEXTURE_2D, textures.grid);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    light.measure();
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, light.mean);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(programs.finish.program);
    gl.uniform1f(programs.finish.uniform('clear'), 1 - backdropWeight);
    drawLight(programs.finish);
    if (backdropBefore !== null && backdropMix >= 1) {
      dropSky(backdropBefore);
      backdropBefore = null;
    }
  };

  return {
    hull: programs.hull,
    light,
    textures,
    heights: heightSpan(hull),
    select,
    ground,
    drawLight,
    get pieces() {
      return pieces;
    },
    get partTriangles() {
      return partTriangles;
    },
    get triangleCount() {
      return triangleCount;
    },
    showPieces(next: ShownHull) {
      if (next.indices !== pieces.indices)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, next.indices, gl.STATIC_DRAW);
      pieces = next;
      partTriangles = pieces.parts.map(({ triangles }) => triangles);
      triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
    },
    draw(eye: Eye, seconds = 0) {
      ground(select(eye), seconds, 0, true);
    },
    mirrored(seconds: number) {
      const sky = backdrop.sky ?? (skyReady ? textures.nebula : null);
      return { sky, mix: backdropMixAt(seconds) };
    },
    shifting() {
      return backdropBefore !== null;
    },
    get sky(): KeptSky {
      return { nebula: textures.nebula, ready: skyReady, backdrop, padding };
    },
    setSky(faces: ImageBitmap[]) {
      createTexture(gl, faces, textures.nebula);
      skyReady = true;
      if (backdrop.clear || backdrop.sky !== null || backdropBefore !== null) return;
      backdropBefore = { sky: null, clear: true };
      backdropFadeStart = null;
    },
    setBackground(faces: ImageBitmap[] | null, clear: boolean, fade: boolean) {
      const next: Backdrop = { sky: faces && createTexture(gl, faces), clear };
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
      dropSky(backdropBefore);
      if (fade) {
        backdropBefore = backdrop;
        backdropFadeStart = null;
      } else {
        dropSky(backdrop);
        backdropBefore = null;
      }
      backdrop = next;
    },
    setPadding(value: number) {
      padding = value;
    },
  };
}

export type Ghost = ReturnType<typeof createGhost>;
