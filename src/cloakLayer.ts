import type { TriangleRun } from './areaDraws.ts';
import { withCloakTextures, type CloakLook, type Veil } from './cloak.ts';
import { cloakBendShaders, crossingShaders, shimmerShaders } from './cloakShaders.ts';
import { createProgram, createTextureMemo, createVolume, type Program } from './gl.ts';
import type { Posed } from './pose.ts';

const INDEX_BYTES = 4;
const RADIUS = 3;
const NEARER = -1;

export interface CloakDraw {
  veil: Veil;
  time: number;
  fill: number;
  hull: readonly TriangleRun[];
  posed: Pick<Posed, 'turns' | 'shifts'> | null;
}

export function createCloakLayer(
  gl: WebGL2RenderingContext,
  { centre, size }: { centre: ArrayLike<number>; size: number }
) {
  const textures = createTextureMemo(gl);
  const looks = new Map<CloakLook<ImageBitmap>, CloakLook<WebGLTexture>>();
  let programs: Record<'crossing' | 'shimmer' | 'bend', Program> | null = null;
  const made = () => {
    if (programs) return programs;
    programs = {
      crossing: createProgram(gl, crossingShaders),
      shimmer: createProgram(gl, shimmerShaders),
      bend: createProgram(gl, cloakBendShaders),
    };
    for (const { program, uniform } of Object.values(programs)) {
      gl.useProgram(program);
      gl.uniform1i(uniform('noise'), 0);
      gl.uniform1i(uniform('map'), 1);
      gl.uniform3f(uniform('centre'), centre[0]!, centre[1]!, centre[2]!);
      gl.uniform1f(uniform('size'), size);
    }
    return programs;
  };
  const worn = (look: CloakLook<ImageBitmap>) => {
    const known =
      looks.get(look) ??
      withCloakTextures(
        look,
        (map) => textures.of(map),
        (map) => createVolume(gl, map)
      );
    looks.set(look, known);
    return known;
  };
  const use = (
    select: (program: Program) => void,
    program: Program,
    { veil, time, fill, posed }: CloakDraw,
    { starts }: CloakLook<unknown>
  ) => {
    const { uniform } = program;
    const radius = starts[RADIUS]!;
    select(program);
    if (posed) {
      gl.uniform4fv(uniform('boneTurns'), posed.turns);
      gl.uniform3fv(uniform('boneShifts'), posed.shifts);
    }
    gl.uniform1f(uniform('radius'), radius);
    gl.uniform3fv(uniform('start'), veil.centre.map((value) => value / radius));
    gl.uniform1f(uniform('reach'), veil.reach / radius);
    gl.uniform1f(uniform('time'), time);
    gl.uniform1f(uniform('fill'), fill);
  };
  const drawHull = (map: WebGLTexture, hull: readonly TriangleRun[]) => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, map);
    for (const { first, count } of hull)
      gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * INDEX_BYTES * 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  };
  return {
    draw(select: (program: Program) => void, look: CloakLook<ImageBitmap>, frame: CloakDraw) {
      if (frame.veil.reach <= 0 || frame.fill <= 0) return;
      const { crossing, shimmer } = made();
      const { noise, crossings, shimmers } = worn(look);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, noise);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(NEARER, NEARER);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use(select, crossing, frame, look);
      for (const { color, noise: factors, map } of crossings) {
        gl.uniform4fv(crossing.uniform('color'), color);
        gl.uniform4fv(crossing.uniform('noiseFactors'), factors);
        drawHull(map, frame.hull);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.enable(gl.CULL_FACE);
      use(select, shimmer, frame, look);
      for (const { color, noise: factors, transform, scroll, map } of shimmers) {
        gl.uniform4fv(shimmer.uniform('color'), color);
        gl.uniform4fv(shimmer.uniform('noiseFactors'), factors);
        gl.uniform4fv(shimmer.uniform('transform'), transform);
        gl.uniform4fv(shimmer.uniform('scroll'), scroll);
        drawHull(map, frame.hull);
      }
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_3D, null);
    },
    bend(select: (program: Program) => void, look: CloakLook<ImageBitmap>, frame: CloakDraw) {
      const { bend: program } = made();
      const { bend } = worn(look);
      use(select, program, frame, look);
      gl.uniform4fv(program.uniform('cells'), bend.cells);
      gl.uniform2f(program.uniform('screen'), gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(program.uniform('bent'), frame.veil.bent * frame.fill);
      gl.uniform1f(program.uniform('chromatic'), bend.factors[1]!);
      gl.enable(gl.CULL_FACE);
      gl.depthMask(false);
      drawHull(bend.map, frame.hull);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
    },
  };
}
