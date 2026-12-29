import { createProgram, type Program } from './gl.ts';
import { common, type Shaders } from './shaders.ts';

export interface TrafficDraw<Texture> {
  track: number[];
  width: number;
  rows: number;
  instances: number[];
  map: Texture;
  frame: number[];
  unit: number;
  glow1: number[];
  glow2: number[];
  booster: number[];
  sizes: number[];
  path: number[];
  sprite: number[];
}

export const INSTANCE_FLOATS = 8;

const numbers = (value: unknown, length?: number): value is number[] =>
  Array.isArray(value) &&
  (length === undefined || value.length === length) &&
  value.every((item) => Number.isFinite(item));

export function isTraffic(value: unknown): value is TrafficDraw<string> {
  if (typeof value !== 'object' || value === null) return false;
  const set = value as Partial<TrafficDraw<string>>;
  return (
    typeof set.map === 'string' &&
    Number.isInteger(set.width) &&
    Number.isInteger(set.rows) &&
    numbers(set.track, set.width! * set.rows!) &&
    numbers(set.instances) &&
    set.instances.length % INSTANCE_FLOATS === 0 &&
    numbers(set.frame, 12) &&
    Number.isFinite(set.unit) &&
    [set.glow1, set.glow2, set.booster, set.sizes, set.path, set.sprite].every((four) =>
      numbers(four, 4)
    )
  );
}

export const trafficShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 start;
layout(location = 1) in vec4 ship;
uniform sampler2D track;
uniform mat3 frame;
uniform vec3 origin;
uniform float unit;
uniform float time;
uniform float pass;
uniform vec4 glow1;
uniform vec4 glow2;
uniform vec4 booster;
uniform vec4 sizes;
uniform vec4 path;
uniform vec4 sprite;
out vec3 tint;
out vec2 at;

float sampled(float along, int row) {
  int last = textureSize(track, 0).x - 1;
  float texel = along * float(last + 1) - 0.5;
  int before = int(floor(texel));
  return mix(
    texelFetch(track, ivec2(clamp(before, 0, last), row), 0).r,
    texelFetch(track, ivec2(clamp(before + 1, 0, last), row), 0).r,
    fract(texel)
  );
}

vec3 flown(float along) {
  int row = int(mod(start.w * 3.0, path.y));
  return vec3(sampled(along, row), sampled(along, row + 1), sampled(along, row + 2));
}

void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 corner = vec2(at.x - 0.5, 0.5 - at.y);
  float along = fract(ship.y * path.z * time + ship.w);
  vec3 here = flown(along);
  vec3 offset = here + path.w * start.xyz;
  vec2 size = ship.x * corner * sizes.xy;
  vec3 colour = mix(glow1.rgb, glow2.rgb, ship.z);
  if (pass > 0.0) {
    vec3 behind = flown(fract(along - sign(ship.y) / path.x)) - here;
    vec3 backward = -vec3(view[0][2], view[1][2], view[2][2]);
    float showing = clamp(dot(backward, behind / max(length(behind), 1e-6)), 0.0, 1.0);
    size = showing * ship.x * corner * sizes.zw;
    colour = booster.rgb;
  }
  vec3 seen = view * (frame * (offset / unit) + origin - eye);
  float metres = abs(seen.z) * unit;
  seen.xy += size * pow(metres, sprite.x) * sprite.y / unit;
  tint = colour * clamp(sprite.z / (seen.z * unit), 0.0, 1.0);
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}`,
  `${common}
uniform sampler2D map;
uniform float fill;
uniform float cover;
in vec3 tint;
in vec2 at;
out vec4 colour;

void main() {
  vec4 texel = texture(map, at);
  colour = vec4(texel.rgb * tint * texel.a * fill, cover);
}`,
];

const UNIFORMS = [
  'track',
  'map',
  'frame',
  'origin',
  'unit',
  'time',
  'pass',
  'glow1',
  'glow2',
  'booster',
  'sizes',
  'path',
  'sprite',
  'fill',
  'cover',
] as const;

interface Loaded {
  array: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  track: WebGLTexture;
  map: WebGLTexture;
  count: number;
  set: Flight;
}

type Flight = TrafficDraw<ImageBitmap> & { warp: number };

export function createTraffic(gl: WebGL2RenderingContext, mapUnit: number, trackUnit: number) {
  const program: Program = createProgram(gl, trafficShaders);
  const on = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program.program, name)])
  ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  let loaded: Loaded[] = [];
  const release = () => {
    for (const { array, buffer, track } of loaded) {
      gl.deleteVertexArray(array);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(track);
    }
    loaded = [];
  };
  const upload = (
    set: Flight,
    textureOf: (image: ImageBitmap) => WebGLTexture
  ): Loaded => {
    const map = textureOf(set.map);
    const array = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(set.instances), gl.STATIC_DRAW);
    for (const location of [0, 1]) {
      gl.enableVertexAttribArray(location);
      const stride = INSTANCE_FLOATS * Float32Array.BYTES_PER_ELEMENT;
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, stride, (location * stride) / 2);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);
    const track = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + trackUnit);
    gl.bindTexture(gl.TEXTURE_2D, track);
    const values = Float32Array.from(set.track);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, set.width, set.rows, 0, gl.RED, gl.FLOAT, values);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { array, buffer, track, map, count: set.instances.length / INSTANCE_FLOATS, set };
  };
  return {
    program,
    get sets() {
      return loaded.length;
    },
    set(
      sets: readonly Flight[],
      textureOf: (image: ImageBitmap) => WebGLTexture
    ) {
      release();
      loaded = sets.map((set) => upload(set, textureOf));
    },
    draw(time: number, fillOf: (warp: number) => number, cover: number) {
      gl.uniform1i(on.map, mapUnit);
      gl.uniform1i(on.track, trackUnit);
      gl.uniform1f(on.time, time);
      gl.uniform1f(on.cover, cover);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      for (const { array, track, map, count, set } of loaded) {
        const fill = fillOf(set.warp);
        if (fill <= 0) continue;
        gl.uniform1f(on.fill, fill);
        gl.bindVertexArray(array);
        gl.activeTexture(gl.TEXTURE0 + mapUnit);
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.activeTexture(gl.TEXTURE0 + trackUnit);
        gl.bindTexture(gl.TEXTURE_2D, track);
        gl.uniformMatrix3fv(on.frame, false, set.frame.slice(0, 9));
        gl.uniform3fv(on.origin, set.frame.slice(9));
        gl.uniform1f(on.unit, set.unit);
        gl.uniform4fv(on.glow1, set.glow1);
        gl.uniform4fv(on.glow2, set.glow2);
        gl.uniform4fv(on.booster, set.booster);
        gl.uniform4fv(on.sizes, set.sizes);
        gl.uniform4fv(on.path, set.path);
        gl.uniform4fv(on.sprite, set.sprite);
        for (const pass of [0, 1]) {
          gl.uniform1f(on.pass, pass);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
        }
      }
    },
    release,
  };
}
