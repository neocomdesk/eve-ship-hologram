const MEAN_SIZE = 128;
export const LIGHT_SAMPLES = 4;
export interface Program {
  program: WebGLProgram;
  uniform: (name: string) => WebGLUniformLocation | null;
}
export type Shaders = readonly [vertex: string, fragment: string];

interface Programs {
  begun: Map<Shaders, ReturnType<typeof startProgram>>;
  made: Map<Shaders, Program>;
}

const programs = new WeakMap<WebGL2RenderingContext, Programs>();

function programsOf(gl: WebGL2RenderingContext) {
  let known = programs.get(gl);
  if (!known) programs.set(gl, (known = { begun: new Map(), made: new Map() }));
  return known;
}

export const madePrograms = (gl: WebGL2RenderingContext): Program[] => [
  ...programsOf(gl).made.values(),
];

const kept = new WeakMap<WebGL2RenderingContext, Map<unknown, unknown>>();

export function keptBy<Made>(
  gl: WebGL2RenderingContext,
  make: (gl: WebGL2RenderingContext) => Made
): Made {
  let own = kept.get(gl);
  if (!own) kept.set(gl, (own = new Map()));
  if (!own.has(make)) own.set(make, make(gl));
  return own.get(make) as Made;
}

export const forgetKept = (gl: WebGL2RenderingContext) => void kept.delete(gl);

function startProgram(gl: WebGL2RenderingContext, [vertex, fragment]: Shaders) {
  const program = gl.createProgram();
  const attach = (type: GLenum, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  };
  const shaders = [attach(gl.VERTEX_SHADER, vertex), attach(gl.FRAGMENT_SHADER, fragment)];
  gl.linkProgram(program);
  return {
    program,
    finish(): Program {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        for (const shader of shaders)
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw new Error(`Cannot compile a WebGL shader: ${gl.getShaderInfoLog(shader)}`);
        throw new Error(`Cannot link a WebGL program: ${gl.getProgramInfoLog(program)}`);
      }
      const found = new Map<string, WebGLUniformLocation | null>();
      const uniform = (name: string) => {
        let at = found.get(name);
        if (at === undefined) found.set(name, (at = gl.getUniformLocation(program, name)));
        return at;
      };
      return { program, uniform };
    },
  };
}

function beginProgram(gl: WebGL2RenderingContext, shaders: Shaders) {
  const { begun } = programsOf(gl);
  let started = begun.get(shaders);
  if (!started) begun.set(shaders, (started = startProgram(gl, shaders)));
  return started;
}

export function createProgram(gl: WebGL2RenderingContext, shaders: Shaders): Program {
  const { begun, made } = programsOf(gl);
  let program = made.get(shaders);
  if (!program) {
    made.set(shaders, (program = beginProgram(gl, shaders).finish()));
    begun.delete(shaders);
  }
  return program;
}

export async function compileAhead(
  gl: WebGL2RenderingContext,
  list: readonly Shaders[],
  signal: AbortSignal
) {
  const { made } = programsOf(gl);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const started = list
    .filter((shaders) => !made.has(shaders))
    .map((shaders) => [shaders, beginProgram(gl, shaders).program] as const);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  for (const [shaders, program] of started) {
    do await pause();
    while (
      !signal.aborted &&
      !gl.isContextLost() &&
      !made.has(shaders) &&
      parallel &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
    );
    if (signal.aborted || gl.isContextLost()) return;
    createProgram(gl, shaders);
  }
}

export function createTexture(
  gl: WebGL2RenderingContext,
  images: ImageBitmap[],
  texture: WebGLTexture = gl.createTexture()
): WebGLTexture {
  const cube = images.length === 6;
  const target = cube ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
  gl.bindTexture(target, texture);
  images.forEach((image, i) => {
    const face = cube ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + i : target;
    gl.texImage2D(face, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  });
  gl.generateMipmap(target);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const anisotropic = gl.getExtension('EXT_texture_filter_anisotropic');
  if (anisotropic) gl.texParameteri(target, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return texture;
}
export function createVolume(gl: WebGL2RenderingContext, slices: ImageBitmap): WebGLTexture {
  const texture = gl.createTexture();
  const { width } = slices;
  gl.bindTexture(gl.TEXTURE_3D, texture);
  gl.texImage3D(
    gl.TEXTURE_3D,
    0,
    gl.RGBA,
    width,
    width,
    slices.height / width,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    slices
  );
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}

export function createTextureMemo(gl: WebGL2RenderingContext) {
  let made = new Map<ImageBitmap, WebGLTexture>();
  return {
    clear() {
      for (const texture of made.values()) gl.deleteTexture(texture);
      made = new Map();
    },
    of(image: ImageBitmap): WebGLTexture {
      const texture = made.get(image) ?? createTexture(gl, [image]);
      made.set(image, texture);
      return texture;
    },
    cube(faces: ImageBitmap[]): WebGLTexture {
      const texture = made.get(faces[0]!) ?? createTexture(gl, faces);
      made.set(faces[0]!, texture);
      return texture;
    },
    volume(slices: ImageBitmap): WebGLTexture {
      const texture = made.get(slices) ?? createVolume(gl, slices);
      made.set(slices, texture);
      return texture;
    },
  };
}
function createDepthCopy(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  let size = '';
  let stale = true;
  const take = () => {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    if (!stale && size === `${width}x${height}`) return { texture, width, height };
    stale = false;
    const drawing = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    if (size !== `${width}x${height}`) {
      size = `${width}x${height}`;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        width,
        height,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
    return { texture, width, height };
  };
  return { take, spoil: () => void (stale = true) };
}

export const depthCopy = (gl: WebGL2RenderingContext) => keptBy(gl, createDepthCopy);

export function addingLight(gl: WebGL2RenderingContext, on: boolean) {
  if (on) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
    gl.depthMask(false);
    return;
  }
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE0);
  gl.depthMask(true);
  gl.blendEquation(gl.FUNC_ADD);
  gl.disable(gl.BLEND);
}
export function drawOver(gl: WebGL2RenderingContext, covers: WebGLUniformLocation | null, count: number) {
  const quads = () => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  gl.colorMask(true, true, true, false);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(covers, 0);
  quads();
  gl.colorMask(false, false, false, true);
  gl.uniform1f(covers, 1);
  quads();
  gl.colorMask(true, true, true, true);
  gl.blendFunc(gl.ONE, gl.ONE);
}
export function createPlainTexture(gl: WebGL2RenderingContext, rgba: number[]): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(rgba)
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return texture;
}
export function createRow(gl: WebGL2RenderingContext, values: number[]): WebGLTexture {
  const texture = gl.createTexture();
  const row = new Float32Array(values);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, row.length, 1, 0, gl.RED, gl.FLOAT, row);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}
export function createFlatTexture(gl: WebGL2RenderingContext, image: ImageBitmap): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}
export function createLightBuffer(gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float'))
    throw new Error('This browser cannot draw light brighter than white');
  const samples = Math.min(LIGHT_SAMPLES, gl.getParameter(gl.MAX_SAMPLES) as number);
  const framebuffer = gl.createFramebuffer();
  const resolveFramebuffer = gl.createFramebuffer();
  const texture = gl.createTexture();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  let size = '';
  const meanFramebuffer = gl.createFramebuffer();
  const mean = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, mean);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(MEAN_SIZE) + 1, gl.RGBA16F, MEAN_SIZE, MEAN_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, meanFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mean, 0);
  const resolve = () => {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFramebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  };
  return {
    texture,
    mean,
    resolve,
    bind() {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (size !== `${width}x${height}`) {
        size = `${width}x${height}`;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFramebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.bindRenderbuffer(gl.RENDERBUFFER, color);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorageMultisample(
          gl.RENDERBUFFER,
          samples,
          gl.DEPTH_COMPONENT24,
          width,
          height
        );
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    measure() {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      resolve();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, resolveFramebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, meanFramebuffer);
      gl.blitFramebuffer(
        0,
        0,
        width,
        height,
        0,
        0,
        MEAN_SIZE,
        MEAN_SIZE,
        gl.COLOR_BUFFER_BIT,
        gl.LINEAR
      );
      gl.bindTexture(gl.TEXTURE_2D, mean);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
}
