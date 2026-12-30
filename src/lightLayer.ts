import { createDepthCopy, type Program } from './gl.ts';
import { LIGHT_VALUES, packLights } from './lights.ts';
import type { Light } from './skin.ts';

type Rgb = [number, number, number];

const BYTES = LIGHT_VALUES * 4;
const FOLLOWS = 7;

export function createLightLayer(gl: WebGL2RenderingContext, program: Program) {
  const vertexArray = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const attribute of [0, 1, 2]) {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, BYTES, attribute * 16);
    gl.vertexAttribDivisor(attribute, 1);
  }
  gl.bindVertexArray(null);
  const copyDepth = createDepthCopy(gl);
  let packed: Float32Array = new Float32Array(0);
  const count = () => packed.length / LIGHT_VALUES;
  const upload = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW);
  };
  return {
    set(lights: readonly Light[], hues: readonly Rgb[], sizes: unknown) {
      packed = packLights(lights, hues, sizes);
      upload();
    },
    follow(slots: Uint8Array) {
      for (let i = 0; i < count(); i++) packed[i * LIGHT_VALUES + FOLLOWS] = slots[i] ?? 0;
      upload();
    },
    draw(
      select: (program: Program) => void,
      time: number,
      fill: number,
      warp: number,
      most = Infinity
    ) {
      if (count() === 0) return;
      gl.activeTexture(gl.TEXTURE1);
      const { texture: depth } = copyDepth();
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.activeTexture(gl.TEXTURE0);
      select(program);
      gl.uniform1f(program.uniform('time'), time);
      gl.uniform1f(program.uniform('fill'), fill);
      gl.uniform1f(program.uniform('warp'), warp);
      gl.uniform1i(program.uniform('sceneDepth'), 1);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(vertexArray);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(count(), most));
      gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST);
    },
  };
}
