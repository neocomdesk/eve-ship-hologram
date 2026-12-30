import { overHull } from './moduleShaders.ts';
import { common, type Shaders } from './shaders.ts';

const within = `
uniform vec3 start;
uniform float reach;
`;
const kept = `
  float away = dot(object - start, object - start);
  if (away > reach * reach) discard;
`;

export const crossingShaders: Shaders = [
  overHull,
  `${common}
precision highp sampler3D;
in vec3 object;
uniform sampler3D noise;
uniform sampler2D map;
uniform vec4 color;
uniform vec4 noiseFactors;
uniform float fill;
${within}
out vec4 colour;
const float WIDTH = 0.1;

float cloud(float scale) {
  float dense = texture(noise, object * scale / noiseFactors.y).r;
  return dense * dense * (3.0 - 2.0 * dense);
}

void main() {
  float ragged = cloud(1.1113) * 0.3 + cloud(0.5113) * 0.5 + cloud(2.1113) * 0.2;
  float across = clamp(ragged + (distance(object, start) - reach) / (WIDTH * noiseFactors.x), 0.0, 1.0);
  colour = vec4(color.rgb, texture(map, vec2(across, 0.0), SHARPER).r * fill);
}`,
];

export const shimmerShaders: Shaders = [
  overHull,
  `${common}
precision highp sampler3D;
in vec3 object;
uniform sampler3D noise;
uniform sampler2D map;
uniform vec4 color;
uniform vec4 noiseFactors;
uniform vec4 transform;
uniform vec4 scroll;
uniform float time;
uniform float fill;
${within}
out vec4 colour;

void main() {
${kept}
  float bumped = object.z + texture(noise, object / noiseFactors.y).r * noiseFactors.z;
  vec2 at = vec2(away, bumped) * transform.xy + transform.zw + fract(scroll.xy * time) + scroll.zw;
  float light = texture(map, at, SHARPER).r;
  light *= light;
  colour = vec4(color.rgb * light * light * fill, 0.0);
}`,
];

export const cloakBendShaders: Shaders = [
  overHull,
  `${common}
in vec3 object;
uniform sampler2D map;
uniform vec4 cells;
uniform vec2 screen;
uniform float bent;
uniform float chromatic;
${within}
out vec4 colour;

void main() {
${kept}
  vec2 at = vec2(gl_FragCoord.x, screen.y - gl_FragCoord.y) / screen;
  at *= cells.x * vec2(cells.y * screen.x / screen.y, 1.0);
  vec2 lens = texture(map, at, SHARPER).rg * 2.0 - 1.0;
  colour = vec4(0.5 + lens * bent, 1.0 / 256.0, chromatic);
}`,
];

export const CLOAK_SHADERS = [crossingShaders, shimmerShaders, cloakBendShaders];
