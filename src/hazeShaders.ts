import { common, PLANE_COVER, ridden } from './shaders.ts';

export const hazeShaders: readonly [vertex: string, fragment: string] = [
  `${common}
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 turn;
layout(location = 2) in vec4 scale;
layout(location = 3) in vec4 tint;
layout(location = 4) in vec2 follows;
${ridden}
uniform float gain;
out vec3 at;
flat out vec3 eyeAt;
flat out vec3 hue;
flat out vec3 shape;

const vec3 CORNERS[8] = vec3[8](
  vec3(-0.5, -0.5, -0.5), vec3(0.5, -0.5, -0.5), vec3(0.5, 0.5, -0.5), vec3(-0.5, 0.5, -0.5),
  vec3(-0.5, -0.5, 0.5), vec3(0.5, -0.5, 0.5), vec3(0.5, 0.5, 0.5), vec3(-0.5, 0.5, 0.5));
const int FACES[24] = int[24](0, 1, 2, 3, 7, 6, 5, 4, 0, 4, 5, 1, 3, 2, 6, 7, 1, 5, 6, 2, 4, 0, 3, 7);
const int TRIANGLES[6] = int[6](0, 1, 2, 0, 2, 3);

vec3 turned(vec3 v) {
  return v + 2.0 * cross(turn.xyz, cross(turn.xyz, v) + turn.w * v);
}

void main() {
  int face = gl_VertexID / 6;
  at = CORNERS[FACES[face * 4 + TRIANGLES[gl_VertexID % 6]]];
  vec3 middle = 0.25 * (CORNERS[FACES[face * 4]] + CORNERS[FACES[face * 4 + 1]] + CORNERS[FACES[face * 4 + 2]] + CORNERS[FACES[face * 4 + 3]]);
  int part = int(follows.y);
  vec3 origin = riding(place.xyz, part);
  mat3 box = mat3(
    riding(place.xyz + turned(vec3(scale.x, 0.0, 0.0)), part) - origin,
    riding(place.xyz + turned(vec3(0.0, scale.y, 0.0)), part) - origin,
    riding(place.xyz + turned(vec3(0.0, 0.0, scale.z)), part) - origin);
  eyeAt = inverse(box) * (eye - origin);
  hue = tint.rgb * mix(1.0, gain, follows.x);
  shape = vec3(place.w, scale.w, tint.w);
  gl_Position = dot(eyeAt - middle, middle) > 0.0 ? project(origin + box * at) : vec4(0.0, 0.0, 2.0, 1.0);
}`,
  `${common}
in vec3 at;
flat in vec3 eyeAt;
flat in vec3 hue;
flat in vec3 shape;
uniform float fill;
uniform highp sampler2D sceneDepth;
out vec4 colour;

const vec2 TAPS[8] = vec2[8](
  vec2(0.75, 0.0), vec2(-0.95787, 0.877488), vec2(0.146617, -1.67063), vec2(1.207334, 1.574752),
  vec2(-2.215605, -0.391909), vec2(2.098815, -1.335095), vec2(-0.70201, 2.611452), vec2(-1.338816, -2.577804));

float surfaceDepth() {
  ivec2 last = textureSize(sceneDepth, 0) - 1;
  float sum = 0.0;
  for (int i = 0; i < 8; i++) {
    float stored = texelFetch(sceneDepth, clamp(ivec2(gl_FragCoord.xy + TAPS[i]), ivec2(0), last), 0).r;
    sum += 0.05 / max(1.0 - stored, 1e-7);
  }
  return 0.125 * sum;
}

void main() {
  vec3 ray = normalize(at - eyeAt);
  float along = dot(eyeAt, ray);
  float half2 = along * along - dot(eyeAt, eyeAt) + 0.25;
  if (half2 < 0.0) discard;
  float falloff = max(shape.x, 0.01);
  float sourceSize = shape.y;
  float chord = 2.0 * sqrt(half2);
  vec3 entry = eyeAt - ray * (along + sqrt(half2));
  vec3 surface = eyeAt + (at - eyeAt) * (surfaceDepth() * gl_FragCoord.w);
  if (dot(surface - entry, ray) < 0.0) discard;
  float open = length(surface - entry);
  float closest = length(eyeAt - ray * along);
  float source = pow(clamp((closest - sourceSize * 0.5) / (-sourceSize * 0.5), 0.0, 1.0), falloff * (1.0 / 3.0));
  float seen = clamp((min(chord, open) - 0.5 * (1.0 - sourceSize) * chord) / (sourceSize * chord), 0.0, 1.0);
  float amount = min(shape.z * source * seen + min(pow(chord, falloff), open), 1.0);
  vec3 light = clamp(amount * hue, 0.0, 1.0);
  colour = vec4(light * fill, ${PLANE_COVER});
}`,
];
