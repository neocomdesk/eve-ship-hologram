import { addingLight, createProgram, createTextureMemo, type Program } from './gl.ts';
import {
  BANNER_VERTEX_FLOATS,
  bannerGeometry,
  bannerLights,
  type Banners,
  type Logos,
} from './banners.ts';
import { bannerShaders } from './bannerShaders.ts';
import { PLANE_COVER } from './shaders.ts';

const STRIDE = BANNER_VERTEX_FLOATS * 4;
const PARTS = [
  [3, 0],
  [3, 3],
  [2, 6],
  [1, 8],
] as const;

interface Emblem {
  texture: WebGLTexture;
  average: number[];
}

function emblemOf(gl: WebGL2RenderingContext, image: ImageBitmap): Emblem {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const drawing = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const smallest = Math.floor(Math.log2(Math.max(image.width, image.height, 1)));
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, smallest);
  const mean = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, mean);
  gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
  gl.deleteFramebuffer(framebuffer);
  return { texture, average: Array.from(mean, (value) => value / 255) };
}

export function createBannerLayer(gl: WebGL2RenderingContext) {
  const banners = createProgram(gl, bannerShaders);
  gl.useProgram(banners.program);
  ['layer1', 'layer2', 'mask', 'image'].forEach((name, unit) =>
    gl.uniform1i(banners.uniform(name), unit)
  );
  const buffer = gl.createBuffer();
  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  PARTS.forEach(([size, offset], attribute) => {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, STRIDE, offset * 4);
  });
  gl.bindVertexArray(null);
  const textures = createTextureMemo(gl);
  let worn: Banners<WebGLTexture> | null = null;
  let runs: ReturnType<typeof bannerGeometry>['runs'] = [];
  let emblems: (Emblem | null)[] = [];
  return {
    programs: [banners],
    set(next: Banners<ImageBitmap> | null) {
      textures.clear();
      worn = null;
      if (next === null) return;
      const geometry = bannerGeometry(next.items);
      runs = geometry.runs;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, geometry.data, gl.STATIC_DRAW);
      worn = { ...next, maps: next.maps.map(textures.of) };
    },
    wear(logos: Logos) {
      for (const emblem of emblems) if (emblem) gl.deleteTexture(emblem.texture);
      emblems = logos.map((image) => (image ? emblemOf(gl, image) : null));
    },
    lights(entry: Pick<Banners<unknown>, 'lights' | 'inners'>) {
      return bannerLights(
        entry,
        emblems.map((emblem) => emblem?.average ?? null)
      );
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (worn === null || !runs.some(({ usage, count }) => count > 0 && emblems[usage])) return;
      addingLight(gl, true);
      select(banners);
      const { layer1, layer2, scroll, color, maps } = worn;
      gl.uniform4fv(banners.uniform('layer1Transform'), layer1);
      gl.uniform4fv(banners.uniform('layer2Transform'), layer2);
      gl.uniform4fv(
        banners.uniform('scrolled'),
        scroll.map((rate) => (rate * time) % 1)
      );
      gl.uniform3fv(banners.uniform('tint'), color);
      gl.uniform1f(banners.uniform('cover'), PLANE_COVER);
      gl.uniform1f(banners.uniform('fill'), fill);
      maps.forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.activeTexture(gl.TEXTURE0 + maps.length);
      gl.bindVertexArray(vertexArray);
      for (const { usage, first, count } of runs) {
        const emblem = emblems[usage];
        if (!emblem || count === 0) continue;
        gl.bindTexture(gl.TEXTURE_2D, emblem.texture);
        gl.drawArrays(gl.TRIANGLES, first, count);
      }
      addingLight(gl, false);
    },
  };
}
