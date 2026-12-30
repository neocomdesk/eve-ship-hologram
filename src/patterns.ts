import { createTexture } from './gl.ts';
import { PATTERN_BLENDS, type PatternBlend } from './designs.ts';
import type { PatternLayer } from './paints.ts';

export const MAX_PATTERN_LAYERS = 2;
const FIRST_UNIT = 8;
const CLAMP = 1;
const BORDER = 2;
const SLOT_SOURCES = 4;

export function patternUniforms(
  layers: readonly PatternLayer<unknown>[],
  blend: PatternBlend = 'normal'
) {
  const shown = Array.from({ length: MAX_PATTERN_LAYERS }, (_, i) => layers[i] ?? null);
  return {
    blend: layers.length < 2 ? 0 : PATTERN_BLENDS.indexOf(blend),
    rows: shown.flatMap((layer) => layer?.rows.slice(0, 8) ?? [0, 0, 0, 0, 0, 0, 0, 0]),
    mirror: shown.map((layer) => layer?.rows[8] ?? 0),
    border: shown.flatMap((layer) => layer?.modes.map((mode) => (mode === BORDER ? 1 : 0)) ?? [0, 0]),
    targets: shown.flatMap((layer) => layer?.targets ?? [0, 0, 0, 0]),
    source: shown.map((layer) => Math.min(layer?.source ?? 0, SLOT_SOURCES)),
    diffuse: shown.flatMap((layer) => layer?.material?.diffuse ?? [0, 0, 0]),
    fresnel: shown.flatMap((layer) => layer?.material?.fresnel ?? [0, 0, 0]),
    gloss: shown.map((layer) => layer?.material?.gloss ?? 0),
  };
}

interface SkinProgram {
  program: WebGLProgram;
  uniform(name: string): WebGLUniformLocation | null;
}

export function createPatterns(gl: WebGL2RenderingContext, skin: SkinProgram, plain: WebGLTexture) {
  let textures: WebGLTexture[] = [];
  let sent = patternUniforms([]);
  gl.useProgram(skin.program);
  for (let i = 0; i < MAX_PATTERN_LAYERS; i++)
    gl.uniform1i(skin.uniform(`patternMask${i}`), FIRST_UNIT + i);
  return {
    set(layers: readonly PatternLayer<ImageBitmap>[], blend?: PatternBlend) {
      for (const texture of textures) gl.deleteTexture(texture);
      textures = layers.slice(0, MAX_PATTERN_LAYERS).map((layer) => {
        const texture = createTexture(gl, [layer.mask]);
        const [u, v] = layer.modes.map((mode) =>
          mode === CLAMP || mode === BORDER ? gl.CLAMP_TO_EDGE : gl.REPEAT
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, u!);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, v!);
        return texture;
      });
      sent = patternUniforms(layers, blend);
    },
    bind() {
      for (let i = 0; i < MAX_PATTERN_LAYERS; i++) {
        gl.activeTexture(gl.TEXTURE0 + FIRST_UNIT + i);
        gl.bindTexture(gl.TEXTURE_2D, textures[i] ?? plain);
      }
      gl.uniform1i(skin.uniform('patternBlend'), sent.blend);
      gl.uniform4fv(skin.uniform('patternRows'), sent.rows);
      gl.uniform2fv(skin.uniform('patternMirror'), sent.mirror);
      gl.uniform4fv(skin.uniform('patternBorder'), sent.border);
      gl.uniform4fv(skin.uniform('patternTargets'), sent.targets);
      gl.uniform1iv(skin.uniform('patternSource'), sent.source);
      gl.uniform3fv(skin.uniform('patternDiffuse'), sent.diffuse);
      gl.uniform3fv(skin.uniform('patternFresnel'), sent.fresnel);
      gl.uniform1fv(skin.uniform('patternGloss'), sent.gloss);
    },
    patterned(on: boolean) {
      gl.uniform1f(skin.uniform('patterned'), on ? 1 : 0);
    },
  };
}
