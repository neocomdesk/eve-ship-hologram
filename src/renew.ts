import { forgetKept, madePrograms } from './gl.ts';

const KINDS = ['Texture', 'Buffer', 'VertexArray', 'Framebuffer', 'Renderbuffer', 'Sampler'] as const;

type Method = (...given: unknown[]) => unknown;

export type Renew = (kept: ReadonlySet<unknown>) => void;

function zeroUniforms(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const floats = new Map<number, (at: WebGLUniformLocation, count: number) => void>([
    [gl.FLOAT, (at, count) => gl.uniform1fv(at, new Float32Array(count))],
    [gl.FLOAT_VEC2, (at, count) => gl.uniform2fv(at, new Float32Array(count * 2))],
    [gl.FLOAT_VEC3, (at, count) => gl.uniform3fv(at, new Float32Array(count * 3))],
    [gl.FLOAT_VEC4, (at, count) => gl.uniform4fv(at, new Float32Array(count * 4))],
    [gl.FLOAT_MAT3, (at, count) => gl.uniformMatrix3fv(at, false, new Float32Array(count * 9))],
    [gl.FLOAT_MAT4, (at, count) => gl.uniformMatrix4fv(at, false, new Float32Array(count * 16))],
    [gl.INT_VEC2, (at, count) => gl.uniform2iv(at, new Int32Array(count * 2))],
    [gl.INT_VEC3, (at, count) => gl.uniform3iv(at, new Int32Array(count * 3))],
    [gl.INT_VEC4, (at, count) => gl.uniform4iv(at, new Int32Array(count * 4))],
    [gl.UNSIGNED_INT, (at, count) => gl.uniform1uiv(at, new Uint32Array(count))],
  ]);
  gl.useProgram(program);
  const active = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < active; i++) {
    const { name, type, size } = gl.getActiveUniform(program, i)!;
    const at = gl.getUniformLocation(program, name);
    if (at === null) continue;
    const zero = floats.get(type);
    if (zero) zero(at, size);
    else gl.uniform1iv(at, new Int32Array(size));
  }
}

function freshState(gl: WebGL2RenderingContext) {
  gl.bindVertexArray(null);
  const attributes = gl.getParameter(gl.MAX_VERTEX_ATTRIBS) as number;
  for (let i = 0; i < attributes; i++) {
    gl.disableVertexAttribArray(i);
    gl.vertexAttribDivisor(i, 0);
    gl.vertexAttrib4f(i, 0, 0, 0, 1);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (const on of [gl.BLEND, gl.CULL_FACE, gl.DEPTH_TEST, gl.POLYGON_OFFSET_FILL]) gl.disable(on);
  gl.blendEquation(gl.FUNC_ADD);
  gl.colorMask(true, true, true, true);
  gl.depthMask(true);
  gl.frontFace(gl.CCW);
  gl.cullFace(gl.BACK);
  gl.activeTexture(gl.TEXTURE0);
}

export function trackResources(gl: WebGL2RenderingContext): Renew {
  const methods = gl as unknown as Record<string, Method>;
  const made = new Map<unknown, Method>();
  for (const kind of KINDS) {
    const create = methods[`create${kind}`]!.bind(gl);
    const drop = methods[`delete${kind}`]!.bind(gl);
    methods[`create${kind}`] = () => {
      const resource = create();
      made.set(resource, drop);
      return resource;
    };
    methods[`delete${kind}`] = (resource) => {
      made.delete(resource);
      drop(resource);
    };
  }
  return (kept) => {
    for (const [resource, drop] of made) {
      if (kept.has(resource)) continue;
      drop(resource);
      made.delete(resource);
    }
    forgetKept(gl);
    for (const { program } of madePrograms(gl)) zeroUniforms(gl, program);
    freshState(gl);
  };
}
