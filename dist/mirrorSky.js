import { createProgram } from "./gl.js";
import { BACKDROP_EXPOSURE, common, storedLight } from "./shaders.js";
export const MIRROR_SIZE = 256;
export const MIRROR_LEVELS = 7;
const SOURCE_SIZE = 128;
const SAMPLES = 64;
const FACES = 6;
const SHEEN_LEVEL = 5;
const BRIGHTEST_SHEEN = 0.131;
export const mirrorLobe = (level) => (2 / (1 + 2 ** (28 * (1 - level / MIRROR_LEVELS)))) ** 0.25;
const facing = `#version 300 es
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
}`;
const towards = `
vec3 towards(vec2 at, int face) {
  if (face == 0) return vec3(1.0, -at.y, -at.x);
  if (face == 1) return vec3(-1.0, -at.y, at.x);
  if (face == 2) return vec3(at.x, 1.0, at.y);
  if (face == 3) return vec3(at.x, -1.0, -at.y);
  if (face == 4) return vec3(at.x, -at.y, 1.0);
  return vec3(-at.x, -at.y, -1.0);
}
`;
export const skyLightShaders = [
    facing,
    `${common}
in vec2 at;
uniform samplerCube sky;
uniform int face;
out vec4 colour;
${storedLight}
${towards}
uniform float apart;
void main() {
  vec3 light = vec3(0.0);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 place = at + vec2(x, y) * apart;
      light += toLinear(unshoulder(textureLod(sky, towards(place, face), 0.0).rgb));
    }
  colour = vec4(light / (9.0 * ${BACKDROP_EXPOSURE.toFixed(1)}), 1.0);
}`,
];
export const lobeShaders = [
    facing,
    `${common}
in vec2 at;
uniform samplerCube sky;
uniform float lobe;
uniform int face;
out vec4 colour;
${towards}
const float PI = 3.14159265;
const int SAMPLES = ${SAMPLES};
const float TEXEL = 4.0 * PI / ${(FACES * SOURCE_SIZE ** 2).toFixed(1)};
uint bitfieldReversed(uint bits) {
  bits = (bits << 16u) | (bits >> 16u);
  bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
  bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
  bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
  return ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
}
void main() {
  vec3 normal = normalize(towards(at, face));
  vec3 right = normalize(cross(abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), normal));
  vec3 up = cross(normal, right);
  float narrow = lobe * lobe;
  vec3 light = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float along = (float(i) + 0.5) / float(SAMPLES);
    float turn = 2.0 * PI * float(bitfieldReversed(uint(i))) * 2.3283064365386963e-10;
    float cosine = sqrt((1.0 - along) / (1.0 + (narrow - 1.0) * along));
    float sine = sqrt(1.0 - cosine * cosine);
    vec3 halfway = right * (sine * cos(turn)) + up * (sine * sin(turn)) + normal * cosine;
    vec3 way = 2.0 * cosine * halfway - normal;
    float weight = dot(normal, way);
    if (weight <= 0.0) continue;
    float spread = cosine * cosine * (narrow - 1.0) + 1.0;
    float density = narrow / (4.0 * PI * spread * spread);
    float level = 0.5 * log2(1.0 / (float(SAMPLES) * density * TEXEL)) + 0.5;
    light += textureLod(sky, way, max(level, 0.0)).rgb * weight;
    total += weight;
  }
  colour = vec4(light / total, 1.0);
}`,
];
export const mixShaders = [
    `${common}
uniform samplerCube sky;
out vec2 at;
flat out float exposure;
${towards}
const int WIDE = ${MIRROR_SIZE >> SHEEN_LEVEL};
void main() {
  float brightest = 0.0;
  for (int i = 0; i < ${FACES} * WIDE * WIDE; i++) {
    vec2 place = (vec2(i % WIDE, i / WIDE % WIDE) + 0.5) * 2.0 / float(WIDE) - 1.0;
    vec3 light = textureLod(sky, towards(place, i / (WIDE * WIDE)), ${SHEEN_LEVEL.toFixed(1)}).rgb;
    brightest = max(brightest, dot(light, vec3(0.2126, 0.7152, 0.0722)));
  }
  exposure = min(1.0, ${BRIGHTEST_SHEEN} / max(brightest, 1e-4));
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
}`,
    `${common}
in vec2 at;
flat in float exposure;
uniform samplerCube sky;
uniform float level;
uniform float share;
uniform int face;
out vec4 colour;
${towards}
void main() {
  colour = vec4(textureLod(sky, towards(at, face), level).rgb * exposure, share);
}`,
];
const cube = (gl, size, levels) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.R11F_G11F_B10F, size, size);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return texture;
};
export function createMirrorSky(gl) {
    const programs = {
        skyLight: createProgram(gl, skyLightShaders),
        lobe: createProgram(gl, lobeShaders),
        mix: createProgram(gl, mixShaders),
    };
    const texture = cube(gl, MIRROR_SIZE, MIRROR_LEVELS + 1);
    const framebuffer = gl.createFramebuffer();
    let followed = null;
    let coming = null;
    let arrived = 0;
    const from = ({ program, uniform }, sky) => {
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky);
        gl.uniform1i(uniform('sky'), 0);
    };
    const drawFaces = ({ uniform }, into, level, size) => {
        gl.viewport(0, 0, size, size);
        for (let face = 0; face < FACES; face++) {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, into, level);
            gl.uniform1i(uniform('face'), face);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
    };
    const filtered = (sky) => {
        const { skyLight, lobe } = programs;
        const into = cube(gl, MIRROR_SIZE, MIRROR_LEVELS + 1);
        const source = cube(gl, SOURCE_SIZE, Math.log2(SOURCE_SIZE) + 1);
        from(skyLight, sky);
        for (const [target, size] of [
            [into, MIRROR_SIZE],
            [source, SOURCE_SIZE],
        ]) {
            gl.uniform1f(skyLight.uniform('apart'), 2 / (size * 3));
            drawFaces(skyLight, target, 0, size);
        }
        from(lobe, source);
        gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
        for (let level = 1; level <= MIRROR_LEVELS; level++) {
            gl.uniform1f(lobe.uniform('lobe'), mirrorLobe(level));
            drawFaces(lobe, into, level, MIRROR_SIZE >> level);
        }
        gl.deleteTexture(source);
        return into;
    };
    const blend = (sky, share) => {
        const { mix } = programs;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        from(mix, sky);
        gl.uniform1f(mix.uniform('share'), share);
        for (let level = 0; level <= MIRROR_LEVELS; level++) {
            gl.uniform1f(mix.uniform('level'), level);
            drawFaces(mix, texture, level, MIRROR_SIZE >> level);
        }
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.BLEND);
    };
    return {
        texture,
        follow(sky, share) {
            if (sky === followed && coming === null)
                return;
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.bindVertexArray(null);
            gl.disable(gl.BLEND);
            gl.disable(gl.DEPTH_TEST);
            gl.disable(gl.CULL_FACE);
            gl.activeTexture(gl.TEXTURE0);
            const first = followed === null;
            if (sky !== followed) {
                if (coming !== null)
                    gl.deleteTexture(coming);
                coming = filtered(sky);
                followed = sky;
                arrived = 0;
            }
            const reached = first ? 1 : share;
            if (reached > arrived)
                blend(coming, (reached - arrived) / (1 - arrived));
            arrived = reached;
            if (arrived >= 1) {
                gl.deleteTexture(coming);
                coming = null;
            }
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        },
    };
}
