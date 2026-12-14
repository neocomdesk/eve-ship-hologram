import {
  FOG_INSTANCE_FLOATS,
  packFog,
  type FogDraw,
  type MaskDraw,
  type PackedFog,
  type Particles,
} from './fog.ts';
import { addingLight, createProgram, createTextureMemo, type Program } from './gl.ts';
import { fogShaders, maskShaders } from './shaders.ts';

const FLOAT_BYTES = 4;
const INSTANCE_BYTES = FOG_INSTANCE_FLOATS * FLOAT_BYTES;
const ATTRIBUTES = FOG_INSTANCE_FLOATS / 4;
const DEFAULT_LOOK = [0, 1, 0, 1, 0];
const NO_GLOW = [0, 1, 0];

type Bound<Draw> = PackedFog<Draw>['groups'][number] & { textures: WebGLTexture[] };

const shared = new WeakMap<WebGL2RenderingContext, { motion: Program; masked: Program }>();

function programsOf(gl: WebGL2RenderingContext) {
  const known = shared.get(gl);
  if (known) return known;
  const motion = createProgram(gl, fogShaders);
  const masked = createProgram(gl, maskShaders);
  gl.useProgram(motion.program);
  ['flipbook', 'ramp', 'flow', 'glow'].forEach((name, unit) =>
    gl.uniform1i(motion.uniform(name), unit)
  );
  gl.useProgram(masked.program);
  ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(masked.uniform(name), unit));
  const made = { motion, masked };
  shared.set(gl, made);
  return made;
}

export function createFogLayer(gl: WebGL2RenderingContext, over = false) {
  const { motion, masked } = programsOf(gl);
  const array = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let attribute = 0; attribute < ATTRIBUTES; attribute++) {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribDivisor(attribute, 1);
  }
  gl.bindVertexArray(null);
  const textures = createTextureMemo(gl);
  const clamped = (image: ImageBitmap, mipmapped = true) => {
    const texture = textures.of(image);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (!mipmapped) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  };
  let motions: Bound<FogDraw<ImageBitmap>>[] = [];
  let masks: Bound<MaskDraw<ImageBitmap>>[] = [];

  const bindGroup = (group: { first: number; textures: WebGLTexture[] }) => {
    for (let attribute = 0; attribute < ATTRIBUTES; attribute++)
      gl.vertexAttribPointer(
        attribute,
        4,
        gl.FLOAT,
        false,
        INSTANCE_BYTES,
        group.first * INSTANCE_BYTES + attribute * 4 * FLOAT_BYTES
      );
    group.textures.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
  };
  const passes = (darkens: boolean, program: Program, count: number) => {
    const darken = program.uniform('darken');
    if (darkens) {
      gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.uniform1f(darken, 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.blendFunc(gl.ONE, gl.ONE);
    }
    gl.uniform1f(darken, 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  };
  const common = (program: Program, time: number, fill: number) => {
    gl.uniform1f(program.uniform('time'), time);
    gl.uniform1f(program.uniform('fill'), fill);
  };

  return {
    set({ draws, masks: maskDraws }: Particles<ImageBitmap>) {
      textures.clear();
      const packed = packFog(draws);
      const packedMasks = packFog(maskDraws, packed.instances.length / FOG_INSTANCE_FLOATS);
      const instances = new Float32Array(packed.instances.length + packedMasks.instances.length);
      instances.set(packed.instances);
      instances.set(packedMasks.instances, packed.instances.length);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STATIC_DRAW);
      motions = packed.groups.map((group) => {
        const { maps, flow, glow } = group.draw;
        return {
          ...group,
          textures: [
            clamped(maps[0]),
            clamped(maps[1], false),
            ...(flow ? [clamped(flow)] : glow ? [clamped(maps[0])] : []),
            ...(glow ? [clamped(glow, false)] : []),
          ],
        };
      });
      masks = packedMasks.groups.map((group) => ({
        ...group,
        textures: group.draw.maps.map((map) => textures.of(map)),
      }));
    },
    clear() {
      textures.clear();
      motions = [];
      masks = [];
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (motions.length === 0 && masks.length === 0) return;
      addingLight(gl, true);
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (motions.length > 0) {
        select(motion);
        common(motion, time, fill);
        gl.uniform1f(motion.uniform('turnBias'), 0);
        gl.uniform1f(motion.uniform('legacy'), over ? 0 : 1);
        for (const group of motions) {
          const { atlas, brightness, look, glowLook, drag, flow, glow } = group.draw;
          bindGroup(group);
          gl.uniform2fv(motion.uniform('atlas'), atlas);
          gl.uniform1f(motion.uniform('brightness'), brightness);
          const shape = look ?? DEFAULT_LOOK;
          gl.uniform4fv(motion.uniform('look'), [
            shape[0]!,
            shape[1]!,
            flow ? shape[2]! : 0,
            shape[3]!,
          ]);
          gl.uniform1f(motion.uniform('loop'), shape[4]!);
          gl.uniform3fv(motion.uniform('glowLook'), glow ? glowLook! : NO_GLOW);
          gl.uniform1f(motion.uniform('drag'), drag ?? 0);
          passes(over, motion, group.count);
        }
      }
      if (masks.length > 0) {
        select(masked);
        common(masked, time, fill);
        gl.uniform2f(masked.uniform('atlas'), 1, 1);
        gl.uniform1f(masked.uniform('loop'), 0);
        for (const group of masks) {
          const { colours, drag } = group.draw;
          bindGroup(group);
          gl.uniform4fv(masked.uniform('colours'), colours);
          gl.uniform1f(masked.uniform('turnBias'), colours[31]!);
          gl.uniform1f(masked.uniform('drag'), drag ?? 0);
          passes(colours[30]! > 0, masked, group.count);
        }
      }
      for (let unit = 3; unit >= 0; unit--) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      addingLight(gl, false);
    },
  };
}
