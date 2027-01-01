import { DECAL_COLUMN, MAX_DECALS } from './decals.ts';
import { MAX_ENGINES } from './engines.ts';
import { cardGlowGlsl } from './cardGlow.ts';
import { LIGHT_SAMPLES } from './gl.ts';
import { GLOWS_PER_DRAW } from './glows.ts';
import {
  COUNT_BITS,
  DIRECTED,
  LIGHT_BASE,
  LIGHT_TEXELS,
  PROFILE_BASE,
  POWERED,
  RIDES,
  TABLE_WIDTH,
} from './lightTable.ts';
import { PROFILE_SAMPLES } from './pointLights.ts';
import { MAX_BONES, MAX_LIGHT_BONES, MAX_TURRET_BONES } from './pose.ts';
import { warpLightGlsl } from './warpMix.ts';

export const BOOSTER_ALWAYS_ON = 0.5;
export const BOOSTER_WARP = 2;
export const PLANE_COVER = 0.5 / LIGHT_SAMPLES;
export const common = `#version 300 es
precision highp float;
precision highp int;

uniform vec3 eye;
uniform mat3 view;
uniform vec2 screenShape;
uniform float lens;

const float FOCAL = 1.762;
const float SHARPER = -1.0;
const float SHOULDER = 4.5;
const float SHOULDER_STRAIGHT = 0.2;

vec3 shoulder(vec3 light) {
  vec3 curved = pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));
  return mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)));
}

vec3 unshoulder(vec3 colour) {
  vec3 curved = pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));
  return mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)));
}

vec4 picking(int i) {
  return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));
}

vec4 project(vec3 point) {
  vec3 seen = view * (point - eye);
  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}
`;
export type Shaders = readonly [vertex: string, fragment: string];
const spinOf = (bones: number) => `
uniform vec4 boneTurns[${bones + 1}];
uniform vec3 boneShifts[${bones + 1}];

vec3 turnedBy(vec3 arm, int index) {
  vec4 turn = boneTurns[index];
  return arm + 2.0 * cross(turn.xyz, cross(turn.xyz, arm) + turn.w * arm);
}

vec3 placedBy(vec3 position, int index) {
  return turnedBy(position, index) + boneShifts[index];
}
`;
export const ridden = `
uniform vec3 centre;
uniform float size;
${spinOf(MAX_BONES)}
vec3 riding(vec3 point, int part) {
  return part > 0 ? (placedBy(point * size + centre, part) - centre) / size : point;
}
`;
const mount = `
layout(location = 4) in mat4 mount;
layout(location = 8) in mat3 mountNormal;
layout(location = 11) in float turretBone;
uniform bool mounted;
uniform vec4 turretTurns[${MAX_TURRET_BONES + 1}];
uniform vec3 turretShifts[${MAX_TURRET_BONES + 1}];

vec3 turretTurned(vec3 arm) {
  vec4 turn = turretTurns[int(turretBone)];
  return arm + 2.0 * cross(turn.xyz, cross(turn.xyz, arm) + turn.w * arm);
}

vec3 turretPlaced(vec3 position) {
  return turretTurned(position) + turretShifts[int(turretBone)];
}

vec3 mounting(vec3 position) {
  return mounted ? (mount * vec4(turretPlaced(position), 1.0)).xyz : position;
}
`;
export const spin = `
layout(location = 3) in float bone;
${spinOf(MAX_BONES)}
vec3 turned(vec3 arm) {
  return turnedBy(arm, int(bone));
}

vec3 placed(vec3 position) {
  return placedBy(position, int(bone));
}
`;
export const BACKDROP_EXPOSURE = 1.5;
export const storedLight = `
vec3 toLinear(vec3 value) {
  return pow(value, vec3(2.2));
}
vec3 encoded(vec3 linear) {
  linear = max(linear, vec3(1e-35));
  return mix(pow(linear, vec3(1.0 / 2.4)) * 1.055 - 0.055, linear * 12.92, lessThan(linear, vec3(0.0031308)));
}
vec3 decoded(vec3 stored) {
  return mix(pow((stored + 0.055) / 1.055, vec3(2.4)), stored / 12.92, lessThanEqual(stored, vec3(0.04045)));
}
`;
const film = `
const float FILM_EXPOSURE = 1.1309;
const float FILM_WHITE = 2.5;
const float FILM_SHOULDER = 0.125;
const float FILM_LINEAR = 0.25;
const float FILM_LINEAR_ANGLE = 0.1;
const float FILM_TOE = 0.15;
const float FILM_TOE_TOP = 0.021;
const float FILM_TOE_BOTTOM = 0.3;

vec3 filmic(vec3 light) {
  vec3 top = light * (FILM_SHOULDER * light + FILM_LINEAR_ANGLE * FILM_LINEAR) + FILM_TOE * FILM_TOE_TOP;
  vec3 bottom = light * (FILM_SHOULDER * light + FILM_LINEAR) + FILM_TOE * FILM_TOE_BOTTOM;
  return top / bottom - FILM_TOE_TOP / FILM_TOE_BOTTOM;
}

vec3 film(vec3 light) {
  return clamp(filmic(2.0 * FILM_EXPOSURE * light) / filmic(vec3(FILM_WHITE)), 0.0, 1.0);
}
`;

export const fullScreen = `${common}
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
}`;
export const nebulaShaders: Shaders = [
  fullScreen,
  `${common}
in vec2 at;
uniform samplerCube nebula;
uniform float space;
uniform float weight;
out vec4 colour;

float starHash(vec3 cell) {
  return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

vec3 deepSpace(vec3 direction) {
  vec3 p = normalize(direction) * 260.0;
  vec3 cell = floor(p);
  float h = starHash(cell);
  float star = step(0.992, h) * smoothstep(0.42, 0.0, length(fract(p) - 0.5)) * pow(fract(h * 91.0), 2.0) * 2.4;
  vec3 tint = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.65), fract(h * 37.0));
  float toSun = max(dot(normalize(direction), normalize(vec3(-0.55, 0.8, 0.4))), 0.0);
  vec3 glare = vec3(1.0, 0.85, 0.6) * (pow(toSun, 220.0) * 2.2 + pow(toSun, 14.0) * 0.1);
  return star * tint + glare;
}

void main() {
  vec3 direction = vec3(at / (FOCAL * screenShape), 1.0) * view;
  vec3 cloud = unshoulder(textureGrad(nebula, direction, dFdx(direction), dFdy(direction)).rgb);
  colour = vec4((cloud * mix(1.0, 0.7, space) * mix(vec3(1.0), vec3(0.75, 1.05, 1.25), space) + deepSpace(direction) * space) * weight, 0.0);
}`,
];
export const hullShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
${spin}
uniform vec3 centre;
uniform float size;
out vec3 point;
out vec3 smoothNormal;
out vec2 at;
void main() {
  point = (placed(position) - centre) / size;
  smoothNormal = turned(normal);
  at = uv;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 smoothNormal;
in vec2 at;
uniform sampler2D normalMap;
uniform float strength;
out vec4 colour;

vec3 detailedNormal() {
  vec3 normal = normalize(smoothNormal);
  vec3 across = cross(dFdy(point), normal);
  vec3 down = cross(normal, dFdx(point));
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec3 u = across * dx.x + down * dy.x;
  vec3 v = across * dx.y + down * dy.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));

  vec2 tilt = texture(normalMap, at).xy * 2.0 - 1.0;
  return normalize((u * tilt.x - v * tilt.y) * size + normal * sqrt(max(0.0, 1.0 - dot(tilt, tilt))));
}

void main() {
  float facing = clamp(dot(detailedNormal(), normalize(eye - point)), 0.0, 1.0);
  float light = strength * 1.25 * (1.0 - facing);
  colour = vec4(light, light, light, light);
}`,
];
export const shadowShaders: Shaders = [
  `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
${spin}
${mount}
uniform vec3 centre;
uniform float size;
uniform float reach;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform vec3 keyDirection;
void main() {
  vec3 point = (placed(mounting(position)) - centre) / size;
  vec3 lp = vec3(dot(point, shadowRight), dot(point, shadowUp), dot(point, keyDirection)) / (reach * 1.05);
  gl_Position = vec4(lp.xy, -lp.z, 1.0);
}`,
  `#version 300 es
precision highp float;
out vec4 colour;
void main() {
  colour = vec4(0.0);
}`,
];
const depthOf = `
uniform highp sampler2D sceneDepth;
float depthAt(ivec2 pixel) {
  float stored = texelFetch(sceneDepth, clamp(pixel, ivec2(0), textureSize(sceneDepth, 0) - 1), 0).r;
  return 0.05 / max(1.0 - stored, 1e-7);
}
`;
export const lightShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 shine;
layout(location = 2) in vec4 tint;
uniform float time;
uniform float warp;
uniform vec3 centre;
uniform float size;
${spinOf(MAX_LIGHT_BONES)}
out vec2 at;
out vec3 hue;
out float level;
out float ahead;
out float near;
void main() {
  vec3 spot = place.xyz;
  int follows = int(shine.w);
  if (follows > 0) spot = (placedBy(spot * size + centre, follows) - centre) / size;
  float lit = max(tint.r, max(tint.g, tint.b));
  hue = mix(tint.rgb, ${warpLightGlsl} * lit, warp);
  float rate = shine.y;
  float peak = rate < 0.002 ? 1.0 : rate * 0.05;
  float cycle = fract(time * rate + shine.z);
  float flash = cycle < peak ? cycle / peak : cycle < rate * 0.2 ? 1.0 - (cycle - peak) / (rate * 0.2 - peak) : 0.0;
  level = 1.0 + flash;
  vec3 seen = view * (spot - eye);
  float reach = lit > 0.0 ? 0.5 * mix(place.w, shine.x, flash) * pow(abs(seen.z) * size, tint.w) : 0.0;
  at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  ahead = seen.z;
  near = max(seen.z - reach, seen.z * 1e-4);
  gl_Position = vec4((seen.xy + at * reach) * FOCAL * screenShape, seen.z - 0.1, seen.z);
}`,
  `${common}
${depthOf}
in vec2 at;
in vec3 hue;
in float level;
in float ahead;
in float near;
uniform float fill;
out vec4 colour;
void main() {
  float surface = depthAt(ivec2(gl_FragCoord.xy));
  float sunk = clamp((1.0 / surface - 1.0 / ahead) / (1.0 / near - 1.0 / ahead), 0.0, 1.0);
  float across = length(at);
  float off = length(vec2(across, sunk));
  float amount = off < 1.0 ? 4.5 * pow(1.1 / (1.0 + 10.0 * off) - 0.1, 1.5) : 0.0;
  float drawn = max(1.0 - fwidth(across), 0.0);
  colour = vec4(hue * amount * drawn * level * fill, 1.0);
}`,
];
const spotlightInstance = `
layout(location = 0) in vec4 rowX;
layout(location = 1) in vec4 rowY;
layout(location = 2) in vec4 rowZ;
layout(location = 3) in vec4 sprite;
layout(location = 4) in vec4 coneHue;
layout(location = 5) in vec4 flareHue;
layout(location = 6) in vec4 spriteHue;
uniform vec3 centre;
uniform float size;
${spinOf(MAX_LIGHT_BONES)}
const vec2 CORNERS[6] = vec2[6](vec2(0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, 1.0), vec2(1.0, 0.0), vec2(1.0));
out vec2 at;
out vec3 hue;
`;
export const LAMP_TAPS = [
  [1.06066, 0],
  [-1.354633, 1.240955],
  [0.207348, -2.362627],
  [1.707429, 2.227036],
  [-3.133339, -0.554242],
  [2.968172, -1.888109],
  [-0.992792, 3.693151],
  [-1.893372, -3.645565],
  [4.107854, 1.500178],
  [-4.273535, 1.764056],
  [2.060125, -4.402372],
  [1.522383, 4.853591],
  [-4.58848, -2.659106],
  [5.382802, -1.183404],
  [-3.285033, 4.672639],
  [-0.75893, -5.856537],
] as const;
export const LAMP_RAMP_METRES = 8;
const spotlightFragment = `${common}
in vec2 at;
in vec3 hue;
uniform sampler2D map;
uniform float fill;
out vec4 colour;
void main() {
  colour = vec4(texture(map, at).rgb * hue * fill, 1.0);
}`;
export const spotlightConeShaders: Shaders = [
  `${common}
${spotlightInstance}
uniform float zOffset;
void main() {
  int quad = gl_VertexID / 6;
  vec2 corner = CORNERS[gl_VertexID % 6];
  float turn = float(quad) * 0.7853982;
  float around = 3.1415927 * corner.x + turn;
  vec3 point = rowX.xyz * cos(around) + rowY.xyz * sin(around) + rowZ.xyz * (zOffset + corner.y) + vec3(rowX.w, rowY.w, rowZ.w);
  vec3 normal = rowX.xyz * cos(turn + 1.5707963) + rowY.xyz * sin(turn + 1.5707963);
  int follows = int(sprite.w);
  if (follows > 0) {
    point = (placedBy(point * size + centre, follows) - centre) / size;
    normal = turnedBy(normal, follows);
  }
  at = vec2(corner.x, 1.0 - corner.y);
  hue = coneHue.rgb * abs(dot(normalize(eye - point), normalize(normal)));
  gl_Position = project(point);
}`,
  spotlightFragment,
];
export const spotlightGlowShaders: Shaders = [
  `${common}
${spotlightInstance}
${depthOf}
const vec2 TAPS[${LAMP_TAPS.length}] = vec2[](${LAMP_TAPS.map(([x, y]) => `vec2(${x.toFixed(6)}, ${y.toFixed(6)})`).join(', ')});

float openness(vec3 seen) {
  vec2 middle = (seen.xy * FOCAL * screenShape / seen.z * 0.5 + 0.5) * vec2(textureSize(sceneDepth, 0));
  float hidden = 0.0;
  for (int i = 0; i < TAPS.length(); i++) {
    float surface = depthAt(ivec2(floor(middle + TAPS[i] * vec2(1.0, -1.0))));
    hidden += smoothstep(0.0, 1.0, 0.5 + (seen.z - surface) * size / ${LAMP_RAMP_METRES.toFixed(1)});
  }
  float open = 1.0 - hidden / float(TAPS.length());
  return open * open;
}

void main() {
  int quad = gl_VertexID / 6;
  vec2 corner = CORNERS[gl_VertexID % 6];
  vec3 source = vec3(rowX.w, rowY.w, rowZ.w);
  vec3 axis = rowZ.xyz;
  int follows = int(sprite.w);
  if (follows > 0) {
    source = (placedBy(source * size + centre, follows) - centre) / size;
    axis = turnedBy(axis, follows);
  }
  vec3 toEye = normalize(eye - source);
  float facing = dot(toEye, normalize(axis));
  vec2 extent = quad == 0 ? sprite.xx * min(max(0.15, facing), 1.0) : sprite.yz * clamp(facing, 0.0, 1.0);
  vec3 seen = view * (source - eye);
  float open = seen.z > 0.0 ? openness(seen) : 0.0;
  seen.xy += (corner - 0.5) * extent;
  at = vec2(corner.x, 1.0 - corner.y);
  hue = (quad == 0 ? spriteHue.rgb : flareHue.rgb) * open;
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}`,
  spotlightFragment,
];
export const engineShaders: Shaders = [
  `${common}
uniform vec4 engines[${MAX_ENGINES}];
uniform vec4 cones[${MAX_ENGINES}];
uniform vec3 coneHues[${MAX_ENGINES}];
uniform float mode;
uniform vec3 centre;
uniform float size;
${spinOf(MAX_LIGHT_BONES)}
out vec2 at;
out float seed;
out float seen;
out float power;
out vec3 coneHue;
void main() {
  vec4 engine = engines[gl_InstanceID];
  bool cone = mode > 1.5;
  vec3 axis = vec3(0.0, 0.0, cone ? 1.0 : -1.0);
  int follows = int(cones[gl_InstanceID].z);
  if (follows > 0) {
    engine.xyz = (placedBy(engine.xyz * size + centre, follows) - centre) / size;
    axis = turnedBy(axis, follows);
  }
  vec3 toEye = normalize(eye - engine.xyz);
  vec3 side = normalize(cross(axis, toEye));
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec3 point;
  if (cone) {
    point = engine.xyz + axis * corner.y * engine.w + side * ((corner.x * 2.0 - 1.0) * cones[gl_InstanceID].x);
    at = vec2(corner.x * 2.0 - 1.0, corner.y);
    seen = 1.0;
  } else {
    vec3 up = normalize(cross(toEye, side));
    point = engine.xyz + axis * engine.w * 0.1 + toEye * engine.w * 0.9 + (side * (corner.x * 2.0 - 1.0) + up * (corner.y * 2.0 - 1.0)) * engine.w * 2.2;
    at = corner * 2.0 - 1.0;
    seen = smoothstep(-0.35, 0.15, dot(toEye, axis));
  }
  seed = float(gl_InstanceID);
  power = cones[gl_InstanceID].y;
  coneHue = coneHues[gl_InstanceID];
  gl_Position = project(point);
}`,
  `${common}
in vec2 at;
in float seed;
in float seen;
in float power;
in vec3 coneHue;
uniform float mode;
uniform float time;
uniform float fill;
out vec4 colour;
void main() {
  vec3 hue;
  if (mode > 1.5) {
    float along = at.y;
    float girth = mix(0.2, 1.0, along);
    hue = coneHue * smoothstep(girth, girth * 0.1, abs(at.x)) * pow(1.0 - along, 1.3) * power * 1.5;
  } else {
    float reach = length(at);
    float halo = pow(max(0.0, 1.0 - reach), 2.2);
    float core = smoothstep(0.5, 0.15, reach);
    float pulse = 0.9 + 0.1 * sin(time * 1.6 + seed * 2.1);
    hue = (vec3(0.55, 0.72, 1.0) * halo * 0.9 + vec3(0.85, 0.92, 1.0) * core * 1.4) * pulse * seen;
  }
  colour = vec4(hue * fill, 1.0);
}`,
];

export const gridShaders: Shaders = [
  `${common}
uniform float height;
out vec3 point;
void main() {
  point = vec3(gl_VertexID & 1, 0, gl_VertexID >> 1) * 120.0 - 60.0;
  point.y = height;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
uniform sampler2D grid;
uniform float cell;
uniform float space;
uniform float weight;
out vec4 colour;

const vec2 LINES = vec2(0.86, 0.98);

void main() {
  float light = pow(texture(grid, point.xz / cell + LINES).r, 1.174);
  float fade = 1.0 / (1.0 + exp((distance(point, eye) - 13.8) / 3.0));
  colour = vec4(light * fade * (1.0 - space) * weight * vec3(0.953, 1.205, 1.561), 0.0);
}`,
];
export const finishShaders: Shaders = [
  fullScreen,
  `${common}
uniform sampler2D light;
uniform sampler2D mean;
uniform float clear;
out vec4 colour;

const float BRIGHT_SHIP = 0.041;
const float DIMMING = 0.56;

void main() {
  float ship = textureLod(mean, vec2(0.5), 20.0).a;
  float dim = min(1.0, pow(BRIGHT_SHIP / max(ship, 1e-4), DIMMING));
  vec4 here = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
  vec3 shown = shoulder((here.rgb - here.a) * dim + here.a);
  float cover = clamp(max(here.a, max(shown.r, max(shown.g, shown.b))), 0.0, 1.0);
  colour = mix(vec4(shown, 1.0), vec4(shown * cover, cover), clear);
}`,
];

const reflecting = `const float PI = 3.14159265;
const float MIRROR_LEVELS = 7.0;
const vec3 SUN_LIGHT = vec3(2.0);

const float LEVEL_TILT = 127.0 / 255.0;
const float BAKED_TILT = 126.0 / 255.0;
const float BAKED_BLUE = 128.0 / 255.0;

vec2 clientTilt(vec2 at, vec2 dx, vec2 dy) {
  vec3 here = texture(normalMap, at).xyz;
  if (abs(here.z - BAKED_BLUE) > 0.01) return (here.xy - LEVEL_TILT) * 2.0;
  vec2 grid = vec2(textureSize(normalMap, 0));
  float shrunk = 0.5 * log2(max(max(dot(dx * grid, dx * grid), dot(dy * grid, dy * grid)), 1e-8));
  vec2 blurred = texture(normalMap, at, 1.0).xy;
  return here.xy - BAKED_TILT + (here.xy - blurred) * clamp(1.0 - shrunk, 0.0, 1.0);
}

vec3 detailedNormal(vec3 smoothed, vec2 at, vec4 relief) {
  vec3 normal = normalize(smoothed);
  vec3 across = cross(dFdy(point), normal);
  vec3 down = cross(normal, dFdx(point));
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec3 u = across * dx.x + down * dy.x;
  vec3 v = across * dx.y + down * dy.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  vec2 tilt = clientTilt(at, dx, dy) + relief.xy;
  return normalize((u * tilt.x - v * tilt.y) * size + normal * (1.0 + relief.z * relief.w));
}

vec3 surroundings(vec3 direction, float roughness) {
  float narrow = pow(roughness, 8.0);
  float level = MIRROR_LEVELS * (1.0 - log2(2.0 / narrow - 1.0) / 28.0);
  return textureLod(mirrorSky, direction, max(level, 0.0)).rgb;
}

vec3 mirrored(vec3 fresnel, float roughness, float facing) {
  vec4 fit = (1.0 - roughness * roughness) * vec4(1.0417, 0.475, 0.01823, 0.25) + vec4(0.0, 0.0, -0.015625, 0.75);
  float grazing = min(fit.y, exp2(-9.28 * facing)) * fit.x + fit.z;
  return clamp(mix(vec3(grazing), vec3(fit.w), fresnel), 0.0, 1.0);
}

vec3 schlick(vec3 fresnel, float cosine) {
  return fresnel + (1.0 - fresnel) * pow(1.0 - cosine, 5.0);
}

vec3 sheen(vec3 fresnel, float roughness, vec3 normal, vec3 toEye, vec3 toLight) {
  vec3 halfway = normalize(toLight + toEye);
  float alpha = roughness * roughness;
  float a2 = alpha * alpha;
  float nh = max(dot(normal, halfway), 0.0);
  float spread = nh * nh * (a2 - 1.0) + 1.0;
  float vh = max(dot(toEye, halfway), 0.0);
  float k = min(1.545 - roughness, 1.0);
  float seen = 1.0 / (vh * vh * k + 1.1 - k);
  return schlick(fresnel, vh) * (a2 / (PI * spread * spread)) * seen;
}

`;

export const skinShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
${spin}
${mount}
uniform vec3 centre;
uniform float size;
uniform sampler2D occlusionMap;
uniform float baseClip;
uniform vec4 patternRows[4];
uniform vec2 patternMirror;
out vec3 point;
out vec3 rest;
out vec3 smoothNormal;
out vec3 restNormal;
out vec2 at;
out float open;
out float lampLit;
out float aboveBase;
out vec4 patternAt;
void main() {
  vec3 placing = mounting(position);
  vec4 across = vec4(abs(placing.x), placing.yz, 1.0);
  vec4 along = vec4(placing, 1.0);
  vec4 first = patternMirror.x > 0.5 ? across : along;
  vec4 second = patternMirror.y > 0.5 ? across : along;
  patternAt = vec4(dot(patternRows[0], first), dot(patternRows[1], first), dot(patternRows[2], second), dot(patternRows[3], second));
  vec3 facing = mounted ? mountNormal * turretTurned(normal) : normal;
  point = (placed(placing) - centre) / size;
  lampLit = bone < 0.5 ? 1.0 : 0.0;
  rest = (placing - centre) / size;
  smoothNormal = turned(facing);
  restNormal = facing;
  at = uv;
  aboveBase = mounted ? turretPlaced(position).y - baseClip : 1.0;
  ivec2 shaded = textureSize(occlusionMap, 0);
  int spot = min(gl_VertexID, shaded.x * shaded.y - 1);
  open = mounted ? 1.0 : texelFetch(occlusionMap, ivec2(spot % shaded.x, spot / shaded.x), 0).r;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 rest;
in vec3 smoothNormal;
in vec3 restNormal;
in vec2 at;
in float open;
in float lampLit;
in float aboveBase;
in vec4 patternAt;
uniform vec4 veil;
uniform float powered;
uniform float engineGain;
uniform sampler2D patternMask0;
uniform sampler2D patternMask1;
uniform vec4 patternBorder;
uniform vec4 patternTargets[2];
uniform int patternSource[2];
uniform vec3 patternDiffuse[2];
uniform vec3 patternFresnel[2];
uniform float patternGloss[2];
uniform float patterned;
uniform int patternBlend;
uniform float flatMaterial;
uniform samplerCube mirrorSky;
uniform sampler2D normalMap;
uniform sampler2D skin;
uniform sampler2D surface;
uniform sampler2D finishMap0;
uniform sampler2D finishMap1;
uniform sampler2D finishMap2;
uniform int finishKind;
uniform vec4 finishData[3];
uniform vec4 detailSelector;
uniform vec3 detailAlbedo;
uniform vec3 detailFresnel;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform vec3 keyDirection;
uniform float time;
uniform vec3 slotDiffuse[4];
uniform vec3 slotFresnel[4];
uniform vec3 slotDust[4];
uniform float slotGloss[4];
uniform vec3 glowColor;
uniform sampler2D dustNoise;
uniform float dirtLevel;
uniform sampler2D heatNoise;
uniform vec3 heatData[4];
uniform float heated;
uniform float cutout;
uniform float paintScale;
uniform float warp;
uniform sampler2D decals;
uniform sampler2D decalSurfaces;
uniform int decalCount;
layout(std140) uniform DecalBoxes {
  vec4 decalRows[${MAX_DECALS * 3}];
  vec4 decalAxes[${MAX_DECALS}];
};
uniform float fill;
uniform float before;
uniform vec2 span;
uniform float grain;
uniform float shadowReach;
uniform float size;
uniform int pointCount;
uniform highp usampler2D lightTable;
uniform vec3 gridLow;
uniform vec3 gridScale;
uniform ivec3 gridCells;
out vec4 colour;
${storedLight}

const float NEAREST_LIGHT = 1000.0;
const float MOST_GLOW = 0.8;
const int PROFILE_SAMPLES = ${PROFILE_SAMPLES};
const float PAINT_GLOSS = 0.4;
const vec3 PAINT_FRESNEL = vec3(0.039);
const vec3 DUST_FRESNEL = vec3(0.019, 0.017, 0.014);
const vec3 DECAL_DUST = vec3(0.0273, 0.0222, 0.0137);
const float CUT_PAINT = 0.502;
const float DUST_REPEATS = 20.0;
const float HULL_GLOW_POWER = 2.4;
const float AMBIENT_FLOOR = 0.12;
const float AMBIENT_GAIN = 5.0;
const float SHADOWED_SUN = 0.55;
const float WRAP = 0.4;
const float SPUN_SUN = 0.5;
const vec3 SPUN_SKY = vec3(0.539, 0.539, 0.647);
const float SPUN_OPEN = 0.6;
const float SHADOW_BLUR = 3.5;
const int SHADOW_TAPS = 2;
const vec3 SCAN = vec3(0.35, 0.9, 1.3);

${reflecting}
float hash(vec3 cell) {
  return fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

vec3 turnedAbout(vec3 v, vec3 axis, float angle) {
  return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
}

uvec4 tableAt(int texel) {
  return texelFetch(lightTable, ivec2(texel % ${TABLE_WIDTH}, texel / ${TABLE_WIDTH}), 0);
}

float profileAt(int index) {
  return dot(uintBitsToFloat(tableAt(${PROFILE_BASE} + index / 4)), picking(index % 4));
}

uint cellHead() {
  ivec3 cell = clamp(ivec3(floor((point - gridLow) * gridScale)), ivec3(0), gridCells - 1);
  int at = cell.x + gridCells.x * (cell.y + gridCells.y * cell.z);
  uvec4 heads = tableAt(at / 4) * uvec4(picking(at % 4));
  return heads.x + heads.y + heads.z + heads.w;
}

float aimed(vec4 aim, vec3 toLight) {
  if (aim.w < 0.0) return 1.0;
  float at = (0.5 + 0.5 * dot(aim.xyz, toLight)) * float(PROFILE_SAMPLES - 1);
  int low = min(int(at), PROFILE_SAMPLES - 1);
  int base = int(aim.w + 0.5) * PROFILE_SAMPLES;
  float next = profileAt(base + min(low + 1, PROFILE_SAMPLES - 1));
  return mix(profileAt(base + low), next, at - float(low));
}

float spread(vec2 cone, vec3 aim, vec3 toLight) {
  if (cone.x <= 0.0) return 1.0;
  float inside = clamp((-dot(aim, toLight) - cone.x) / max(cone.y - cone.x, 1e-4), 0.0, 1.0);
  return inside * inside;
}

vec3 pointBounce(vec3 diffuse, vec3 fresnel, float roughness, float widened, float nl, float nv, float nh, float lh, float grazing) {
  float a = min(roughness * roughness + widened, 1.0);
  float spread = nh * nh * (a * a - 1.0) + 1.0;
  float seen = 0.5 / max(nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a), 1e-5);
  vec3 mirrored = schlick(fresnel, lh);
  float horizon = clamp((1.0 - a) * grazing * 10.0 + 1.0, 0.0, 1.0);
  return ((1.0 - mirrored) * diffuse + mirrored * (a * a * seen / (spread * spread))) * horizon;
}

vec3 pointLit(vec3 normal, vec3 toEye, vec3 diffuse, vec3 fresnel, float gloss, float clean, vec3 dustyDiffuse, vec3 dustyFresnel, float dustyGloss, float dirt) {
  vec3 lit = vec3(0.0);
  vec3 face = normalize(smoothNormal);
  float nv = abs(dot(normal, toEye)) + 1e-5;
  float roughness = clamp(1.0 - gloss, 0.12, 1.0);
  float dustyRoughness = clamp(1.0 - dustyGloss, 0.12, 1.0);
  uint head = cellHead();
  int listed = int(head & ${(1 << COUNT_BITS) - 1}u);
  int list = ${LIGHT_BASE} + pointCount * ${LIGHT_TEXELS} + int(head >> ${COUNT_BITS});
  uvec4 held = uvec4(0);
  for (int i = 0; i < listed; i++) {
    if (i % 8 == 0) held = tableAt(list + i / 8);
    uint entry = held.x & 0xffffu;
    held = i % 2 == 1 ? held.yzwx : uvec4(held.x >> 16, held.yzw);
    int at = ${LIGHT_BASE} + int(entry & ${POWERED - 1}u) * ${LIGHT_TEXELS};
    float rides = (entry & ${RIDES}u) > 0u ? 1.0 : 0.0;
    vec4 spot = uintBitsToFloat(tableAt(at));
    float gain = (entry & ${POWERED}u) > 0u ? engineGain : 1.0;
    spot.w *= gain;
    vec3 away = spot.xyz - point;
    float span = length(away);
    if (span >= spot.w || span <= 0.0) continue;
    vec3 toLight = away / span;
    float nl = dot(normal, toLight) * max(lampLit, rides);
    if (nl <= 0.0) continue;
    float along = 1.0;
    if ((entry & ${DIRECTED}u) > 0u) {
      vec4 aim = uintBitsToFloat(tableAt(at + 2));
      vec2 cone = uintBitsToFloat(tableAt(at + 3)).xy;
      along = aimed(aim, toLight) * spread(cone, aim.xyz, toLight);
      if (along <= 0.0) continue;
    }
    vec4 hue = uintBitsToFloat(tableAt(at + 1));
    float rim = 1.0 / (spot.w * size + 0.001);
    float fall = clamp((1.0 / (span * size + 0.001) - rim) / (NEAREST_LIGHT - rim), 0.0, 1.0) * NEAREST_LIGHT;
    float glow = clamp(hue.w * spot.w / span, 0.0, MOST_GLOW);
    float widened = glow * glow * glow * glow;
    vec3 halfway = normalize(toLight + toEye);
    float nh = max(dot(normal, halfway), 0.0);
    float lh = max(dot(toLight, halfway), 0.0);
    float grazing = dot(face, toLight);
    vec3 bounced = pointBounce(diffuse, fresnel, roughness, widened, nl, nv, nh, lh, grazing) * clean;
    if (dirt > 0.0) bounced += pointBounce(dustyDiffuse, dustyFresnel, dustyRoughness, widened, nl, nv, nh, lh, grazing) * dirt;
    lit += hue.rgb * bounced * (gain * fall * (1.0 - glow) * nl * along);
  }
  return lit;
}

vec3 shaded(vec3 diffuse, vec3 fresnel, float gloss, vec3 normal, vec3 toEye, vec3 keyDirection, float key, vec3 ambient) {
  float roughness = clamp(1.0 - gloss, 0.12, 1.0);
  vec3 around = mirrored(fresnel, roughness, max(dot(normal, toEye), 0.0));
  float towards = max(dot(keyDirection, normalize(keyDirection + toEye)), 0.0);
  vec3 scattered = 1.0 - schlick(fresnel, towards);
  vec3 light = diffuse * (scattered * SUN_LIGHT * key + (1.0 - around) * ambient);
  light += sheen(fresnel, roughness, normal, toEye, keyDirection) * SUN_LIGHT * key;
  vec3 mirror = reflect(-toEye, normal);
  float open = clamp(10.0 * (1.0 - roughness * roughness) * dot(normalize(smoothNormal), mirror) + 1.0, 0.0, 1.0);
  return light + surroundings(mirror, roughness) * around * open;
}

float patternCover(sampler2D mask, vec2 at, vec2 border) {
  vec2 outside = min(vec2(lessThan(at, vec2(0.0))) + vec2(greaterThan(at, vec2(1.0))), 1.0);
  vec2 kept = 1.0 - outside * border;
  return texture(mask, at).r * kept.x * kept.y * patterned;
}

vec2 blended(vec2 cover) {
  float both = cover.x * cover.y;
  if (patternBlend == 1) return vec2(max(cover.x - cover.y, 0.0), 0.0);
  if (patternBlend == 2) return vec2(cover.x + cover.y - 2.0 * both, 0.0);
  if (patternBlend == 3) return vec2(cover.x, both);
  if (patternBlend == 4) return vec2(cover.x, cover.y - both);
  return cover;
}

float woven(float material) {
  if (finishKind != 1) return material;
  float weight = clamp(1.031915 - abs(material * 3.191489), 0.0, 1.0);
  vec2 tiled = at * finishData[0].x;
  float c = cos(finishData[0].y);
  float s = sin(finishData[0].y);
  float thread = texture(finishMap0, vec2(c * tiled.x - s * tiled.y, s * tiled.x + c * tiled.y)).r;
  return mix(material, thread, weight);
}

vec4 plating(sampler2D map, vec4 data) {
  vec4 found = texture(map, at * data.x + data.zw);
  return vec4(2.0 * (found.rgb + vec3(0.002, 0.002, 0.0)) - 1.0, found.a);
}

void main() {
  if (aboveBase < 0.0) discard;
  if (dot(rest - veil.xyz, rest - veil.xyz) < veil.w) discard;
  float height = clamp((rest.y - span.x) / (span.y - span.x), 0.0, 1.0);
  float local = height * 0.84 + mix(0.08, hash(floor(rest * 24.0)) * 0.16, grain);
  float front = mix(-0.08, 1.16, fill);
  float behind = front - local;
  if (before > 0.5 ? behind >= 0.0 : behind < 0.0) discard;

  vec4 paint = texture(skin, at);
  vec4 finish = texture(surface, at);
  if (cutout > 0.5 && finish.g >= CUT_PAINT) discard;
  vec3 tone = toLinear(paint.rgb);
  vec3 diffuse = vec3(0.0);
  vec3 fresnel = vec3(0.0);
  vec3 dust = vec3(0.0);
  float gloss = 0.0;
  vec3 heat = vec3(0.0);
  vec2 cover = blended(vec2(
    patternCover(patternMask0, patternAt.xy, patternBorder.xy),
    patternCover(patternMask1, patternAt.zw, patternBorder.zw)));
  float material = woven(flatMaterial < 0.0 ? paint.a : flatMaterial);
  float detailed = 0.0;
  for (int i = 0; i < 4; i++) {
    float share = clamp(1.0319 - 3.1915 * abs(material - float(i) / 3.0), 0.0, 1.0);
    vec3 slotD = slotDiffuse[i];
    vec3 slotF = slotFresnel[i];
    float slotG = slotGloss[i];
    for (int l = 0; l < 2; l++) {
      float laid = dot(cover, picking(l).xy) * dot(patternTargets[l], picking(i));
      int source = patternSource[l];
      slotD = mix(slotD, source < 4 ? slotDiffuse[min(source, 3)] : patternDiffuse[l], laid);
      slotF = mix(slotF, source < 4 ? slotFresnel[min(source, 3)] : patternFresnel[l], laid);
      slotG = mix(slotG, source < 4 ? slotGloss[min(source, 3)] : patternGloss[l], laid);
    }
    diffuse += slotD * share;
    fresnel += slotF * share;
    dust += slotDust[i] * share;
    gloss += slotG * share;
    heat += heatData[i] * share;
    if (finishKind == 2) detailed += detailSelector[i] * share;
  }
  vec4 relief = vec4(0.0);
  if (finishKind == 2) {
    vec4 one = plating(finishMap0, finishData[0]);
    vec4 two = plating(finishMap1, finishData[1]);
    vec4 three = plating(finishMap2, finishData[2]);
    float grooved = clamp(finishData[0].y * one.a + finishData[1].y * two.a + finishData[2].y * three.a, 0.0, 1.0) * detailed;
    diffuse = mix(diffuse, detailAlbedo, grooved);
    fresnel = mix(fresnel, detailFresnel, grooved);
    relief = vec4((one.xyz + two.xyz + three.xyz) * detailed, 1.0);
  }
  float painted = finish.g * paintScale;
  gloss = mix(gloss * finish.r, PAINT_GLOSS, painted);
  fresnel = mix(fresnel, PAINT_FRESNEL, painted);
  diffuse = mix(diffuse, vec3(1.0), painted) * tone;

  vec4 noise = texture(dustNoise, at * DUST_REPEATS) + 0.5;
  float dirt = clamp(finish.b * noise.w / (1.0 - dirtLevel), 0.0, 1.0);
  float clean = pow(1.0 - dirt, 3.0);
  vec3 dustyDiffuse = tone * dust * noise.x;
  vec3 dustyFresnel = DUST_FRESNEL * noise.y;
  float dustyGloss = PAINT_GLOSS * finish.r * noise.z;

  vec3 normal = detailedNormal(smoothNormal, at, relief);
  vec3 faceNormal = normalize(restNormal);
  int decalHigh = min(decalCount, ${DECAL_COLUMN});
  float decalWide = float((decalCount + ${DECAL_COLUMN - 1}) / ${DECAL_COLUMN});
  for (int i = 0; i < ${MAX_DECALS}; i++) {
    if (i >= decalCount) break;
    vec4 at4 = vec4(rest, 1.0);
    vec3 box = vec3(dot(decalRows[i * 3], at4), dot(decalRows[i * 3 + 1], at4), dot(decalRows[i * 3 + 2], at4));
    if (any(lessThan(box, vec3(0.0))) || any(greaterThan(box, vec3(1.0)))) continue;
    float repeats = decalAxes[i].w;
    vec2 place = box.yz;
    if (repeats > 0.0) {
      vec2 around = box.yz * 2.0 - 1.0;
      place = vec2(fract((atan(around.y, around.x) / (2.0 * PI) + 0.5) * repeats), box.x);
    } else if (abs(dot(faceNormal, decalAxes[i].xyz)) < 0.35) {
      continue;
    }
    place = clamp(place, 0.004, 0.996);
    float column = float(i / ${DECAL_COLUMN});
    float row = (float(i % ${DECAL_COLUMN}) + place.y) / float(decalHigh);
    vec2 cell = vec2((column + place.x * 0.5) / decalWide, row);
    vec4 mark = texture(decals, cell);
    vec3 marked = toLinear(mark.rgb);
    diffuse = mix(diffuse, marked, mark.a);
    dustyDiffuse = mix(dustyDiffuse, marked * DECAL_DUST * noise.x, mark.a);
    fresnel = mix(fresnel, texture(decals, cell + vec2(0.5 / decalWide, 0.0)).rgb, mark.a);
    vec3 bend = texture(decalSurfaces, vec2((column + place.x) / decalWide, row)).rgb;
    gloss = mix(gloss, bend.b, mark.a);
    dustyGloss = mix(dustyGloss, PAINT_GLOSS * bend.b * noise.z, mark.a);
    vec3 bent = turnedAbout(normal, normalize(decalRows[i * 3 + 1].xyz), 0.5 - bend.g);
    bent = turnedAbout(bent, normalize(decalRows[i * 3 + 2].xyz), 0.5 - bend.r);
    normal = normalize(mix(normal, bent, mark.a));
  }

  vec3 toEye = normalize(eye - point);
  float facing = max(dot(normal, toEye), 0.0);

  vec3 offset = point + normal * 0.004;
  vec3 lp = vec3(dot(offset, shadowRight), dot(offset, shadowUp), dot(offset, keyDirection)) / (shadowReach * 1.05);
  vec2 shadowAt = lp.xy * 0.5 + 0.5;
  float shadowRef = 0.5 - 0.5 * lp.z - 0.0008;
  float lit = 0.0;
  for (int i = -SHADOW_TAPS; i <= SHADOW_TAPS; i++) {
    for (int j = -SHADOW_TAPS; j <= SHADOW_TAPS; j++) {
      lit += texture(shadowMap, vec3(shadowAt + vec2(float(i), float(j)) * (SHADOW_BLUR / float(textureSize(shadowMap, 0).x)), shadowRef));
    }
  }
  lit /= float((2 * SHADOW_TAPS + 1) * (2 * SHADOW_TAPS + 1));
  float spun = 1.0 - lampLit;
  float key = mix(max((dot(normal, keyDirection) + WRAP) / (1.0 + WRAP), 0.0) * mix(SHADOWED_SUN, 1.0, lit), SPUN_SUN, spun);
  vec3 ambient = (surroundings(mix(normal, SPUN_SKY, spun), 1.0) + AMBIENT_FLOOR) / PI * AMBIENT_GAIN;
  vec3 light = shaded(diffuse, fresnel, gloss, normal, toEye, keyDirection, key, ambient) * clean;
  if (dirt > 0.0) light += shaded(dustyDiffuse, dustyFresnel, dustyGloss, normal, toEye, keyDirection, key, ambient) * dirt;
  light *= mix(open, max(open, SPUN_OPEN), spun);
  if (pointCount > 0) light += powered * pointLit(normal, toEye, diffuse, fresnel, gloss, clean, dustyDiffuse, dustyFresnel, dustyGloss, dirt);

  float glowing = finish.a;
  if (heated > 0.5) {
    vec2 rising = texture(heatNoise, (at + heat.x * time) * heat.y).xy;
    vec2 falling = texture(heatNoise, (at - heat.x * time) * heat.y).zw;
    glowing = texture(surface, at + (rising * falling - 0.5) * heat.z).a;
  }
  light += powered * pow(glowing, HULL_GLOW_POWER) * mix(glowColor, ${warpLightGlsl} * max(glowColor.r, max(glowColor.g, glowColor.b)), warp);
  float rim = pow(1.0 - facing, 3.0);
  float edge = smoothstep(0.035, 0.0, behind) * (1.0 - before);
  light += SCAN * edge * 1.1;
  light += SCAN * rim * 0.5 * smoothstep(0.85, 1.0, fill) * smoothstep(1.0, 0.9, fill) * (1.0 - before);
  colour = vec4(encoded(light), 1.0);
}`,
];

export const planeShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 row0;
layout(location = 1) in vec4 row1;
layout(location = 2) in vec4 row2;
layout(location = 3) in vec4 tint;
layout(location = 4) in vec4 layer1Transform;
layout(location = 5) in vec4 layer2Transform;
layout(location = 6) in vec4 layer1Scroll;
layout(location = 7) in vec4 layer2Scroll;
layout(location = 8) in vec4 scrolled;
layout(location = 9) in float fade;
layout(location = 10) in float ride;
${ridden}
uniform float atlas;
out vec3 point;
out vec3 facing;
out vec3 hue;
out vec4 layerAt;
out vec2 maskAt;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec4 local = vec4(corner - 0.5, 0.0, 1.0);
  int part = int(ride);
  point = riding(vec3(dot(row0, local), dot(row1, local), dot(row2, local)), part);
  vec3 across = vec3(row0.z, row1.z, row2.z);
  facing = part > 0 ? turnedBy(across, part) : across;
  hue = tint.rgb * fade;
  vec2 at = vec2(corner.x, 1.0 - corner.y);
  layerAt.xy = scrolled.xy + layer1Scroll.zw + at * layer1Transform.xy + layer1Transform.zw;
  layerAt.zw = scrolled.zw + layer2Scroll.zw + at * layer2Transform.xy + layer2Transform.zw;
  float row = floor(tint.w / atlas);
  maskAt = vec2(at.x + tint.w - row * atlas, at.y + row) / atlas;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 facing;
in vec3 hue;
in vec4 layerAt;
in vec2 maskAt;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform float haze;
uniform float fill;
out vec4 colour;

void main() {
  float seen = abs(dot(normalize(eye - point), normalize(facing)));
  vec3 light = texture(layer1, layerAt.xy, SHARPER).rgb * texture(layer2, layerAt.zw, SHARPER).rgb * texture(mask, maskAt, SHARPER).rgb;
  colour = vec4(light * hue * mix(1.0, seen, haze) * fill, ${PLANE_COVER});
}`,
];

export const glowShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
${spin}
uniform vec3 centre;
uniform float size;
out vec3 rest;
out vec3 restNormal;
void main() {
  rest = (position - centre) / size;
  restNormal = normal;
  gl_Position = project((placed(position) - centre) / size);
}`,
  `${common}
in vec3 rest;
in vec3 restNormal;
uniform sampler2D mask;
uniform sampler2D glow;
uniform int count;
uniform vec4 rows[${GLOWS_PER_DRAW * 3}];
uniform vec4 looks[${GLOWS_PER_DRAW}];
uniform vec4 moved[${GLOWS_PER_DRAW}];
uniform vec3 hues[${GLOWS_PER_DRAW}];
uniform float fill;
uniform float warp;
out vec4 colour;
${storedLight}

const float TURN = 6.2831853;
const float FACING = 0.35;
const float GLOW_POWER = 2.4;

vec3 boxed(int i, vec3 across) {
  return vec3(dot(rows[i * 3].xyz, across), dot(rows[i * 3 + 1].xyz, across), dot(rows[i * 3 + 2].xyz, across));
}

vec2 spun(vec2 at, vec4 move) {
  return vec2(move.z * at.x - move.w * at.y, move.w * at.x + move.z * at.y);
}

vec2 slidPlace(vec2 at, vec2 way, vec2 moving) {
  return at + way * (moving - at);
}

void main() {
  vec3 restX = dFdx(rest);
  vec3 restY = dFdy(rest);
  vec3 faceNormal = normalize(restNormal);
  vec3 light = vec3(0.0);
  for (int i = 0; i < ${GLOWS_PER_DRAW}; i++) {
    if (i >= count) break;
    vec3 box = boxed(i, rest) + vec3(rows[i * 3].w, rows[i * 3 + 1].w, rows[i * 3 + 2].w);
    vec4 look = looks[i];
    if (look.x < 0.5) box.x = max(box.x, 0.0);
    if (any(lessThan(box, vec3(0.0))) || any(greaterThan(box, vec3(1.0)))) continue;
    vec3 boxX = boxed(i, restX);
    vec3 boxY = boxed(i, restY);
    vec2 at = box.yz;
    vec2 atX = boxX.yz;
    vec2 atY = boxY.yz;
    if (look.x > 0.5) {
      vec2 around = box.yz * 2.0 - 1.0;
      float sweep = 2.0 * look.y / (TURN * max(dot(around, around), 1e-6));
      at = vec2((atan(around.y, around.x) / TURN + 0.5) * look.y, box.x);
      atX = vec2((around.x * boxX.z - around.y * boxX.y) * sweep, boxX.x);
      atY = vec2((around.x * boxY.z - around.y * boxY.y) * sweep, boxY.x);
    } else if (dot(faceNormal, normalize(rows[i * 3].xyz)) > -FACING) {
      continue;
    }
    float cover = textureGrad(mask, at, atX, atY).r;
    if (look.x < 0.5) cover *= cover;
    vec2 still = 1.0 - look.zw;
    vec2 slid = spun(slidPlace(at, look.zw, moved[i].xy) - 0.5, moved[i]) + 0.5;
    float level = textureGrad(glow, slid, spun(atX * still, moved[i]), spun(atY * still, moved[i])).r;
    vec3 hue = mix(hues[i], ${warpLightGlsl} * max(hues[i].r, max(hues[i].g, hues[i].b)), warp);
    light += encoded(hue * (pow(level, GLOW_POWER) * cover));
  }
  colour = vec4(light * fill, 0.0);
}`,
];

export const edgeLight = `
uniform vec3 fresnel;

float edgeBy(vec3 toEye, vec3 normal, vec3 factors) {
  float seen = clamp(dot(toEye, normal) - factors.z, 0.0, 1.0);
  float power = pow(max(1.0 - seen, 0.0001), factors.x);
  return factors.y < 0.0 ? (1.0 - min(power, 1.0)) * -factors.y : power * factors.y;
}

float edgeLight(vec3 toEye, vec3 normal) {
  return edgeBy(toEye, normal, fresnel);
}
`;

export const layerPlacing = `
  mat3 axes = part > 0
    ? mat3(turnedBy(frame[0], part), turnedBy(frame[1], part), turnedBy(frame[2], part))
    : frame;
  vec3 middle = riding(origin, part);
  mat3 spin = mat3(1.0);
  if (facing > 2.5) {
    axes = mat3(
      vec3(view[0][0], view[1][0], view[2][0]),
      vec3(view[0][1], view[1][1], view[2][1]),
      -vec3(view[0][2], view[1][2], view[2][2])
    ) * frame;
    if (facing > 3.5) {
      vec3 ahead = part > 0 ? turnedBy(axis, part) : axis;
      float front = max(0.0, dot(normalize(eye - middle), ahead));
      axes *= front * front;
    }
  } else if (facing > 1.5) {
    vec3 sight = normalize(eye - middle);
    vec3 side = normalize(cross(abs(sight.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), sight));
    axes = mat3(side, cross(sight, side), sight) * frame;
  } else if (facing > 0.5) {
    vec3 toward = eye - middle;
    vec2 seen = vec2(dot(normalize(axes[0]), toward), dot(normalize(axes[2]), toward));
    float away = length(seen);
    vec2 turn = away > 0.0 ? seen / away : vec2(0.0, 1.0);
    spin = mat3(turn.y, 0.0, -turn.x, 0.0, 1.0, 0.0, turn.x, 0.0, turn.y);
  }
`;

export const effectShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
uniform mat3 frame;
uniform vec3 origin;
uniform float facing;
uniform vec4 transforms[3];
uniform vec2 offsets[3];
uniform vec4 transforms2[3];
uniform vec2 offsets2[3];
uniform vec3 fresnel2;
uniform int part;
uniform vec4 soft;
uniform vec3 axis;
${ridden}
${edgeLight}
out vec3 point;
out vec3 outward;
out vec4 layerAt;
out vec2 maskAt;
out vec4 layerAt2;
out vec2 maskAt2;
out float edge;
out float edge2;
out float ahead;
out float span;
out vec3 object;
out vec2 maskUv;

vec2 placed(vec4 transform, vec2 offset) {
  return uv * transform.zw + transform.xy + offset;
}

void main() {
${layerPlacing}
  object = position;
  maskUv = uv;
  vec3 local = spin * position;
  vec3 localNormal = spin * normal;
  point = axes * local + middle;
  outward = normalize(axes * localNormal);
  edge = edgeLight(normalize(eye - point), outward);
  layerAt = vec4(placed(transforms[0], offsets[0]), placed(transforms[1], offsets[1]));
  maskAt = placed(transforms[2], offsets[2]);
  edge2 = edgeBy(normalize(eye - point), outward, fresnel2);
  layerAt2 = vec4(placed(transforms2[0], offsets2[0]), placed(transforms2[1], offsets2[1]));
  maskAt2 = placed(transforms2[2], offsets2[2]);
  ahead = (view * (point + vec3(0.0, 0.0, soft.x) - eye)).z + soft.y;
  span = soft.z + soft.w * length(axes[2]);
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 outward;
in vec4 layerAt;
in vec2 maskAt;
in vec4 layerAt2;
in vec2 maskAt2;
in float edge;
in float edge2;
in float ahead;
in float span;
uniform highp sampler2D sceneDepth;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform sampler2D layer3;
uniform sampler2D layer4;
uniform sampler2D mask2;
uniform vec3 tint;
uniform vec3 tint2;
uniform float alpha2;
uniform float dual;
uniform float single;
uniform float perVertex;
uniform float cover;
uniform float fill;
uniform float alpha;
uniform float blended;
uniform float darken;
${edgeLight}
out vec4 colour;

void main() {
  float lit = perVertex > 0.5 ? edge : edgeLight(normalize(eye - point), normalize(outward));
  vec4 second = mix(texture(layer2, layerAt.zw, SHARPER), vec4(1.0), single);
  vec4 map = texture(layer1, layerAt.xy, SHARPER) * second * texture(mask, maskAt, SHARPER);
  vec3 shone = map.rgb * tint * lit;
  float covered = map.a * alpha;
  if (dual > 0.5) {
    vec4 more = texture(layer3, layerAt2.xy, SHARPER) * texture(layer4, layerAt2.zw, SHARPER) * texture(mask2, maskAt2, SHARPER);
    shone += more.rgb * tint2 * edge2;
    covered = covered * lit + more.a * alpha2 * edge2;
  }
  float kept = blended > 0.5 ? clamp(covered, 0.0, 1.0) : 1.0;
  float fade = 1.0;
  if (span > 0.0) {
    float stored = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).r;
    fade = clamp((0.05 / max(1.0 - stored, 1e-7) - ahead) / span, 0.0, 1.0);
  }
  colour = darken > 0.0
    ? vec4(0.0, 0.0, 0.0, kept * fill * fade)
    : vec4(shone * kept * fill * fade * (blended > 0.5 ? fade : 1.0), cover);
}`,
];

export const glassShaders: Shaders = [
  effectShaders[0],
  `${common}
in vec3 point;
in vec3 outward;
in vec4 layerAt;
uniform samplerCube mirrorSky;
uniform sampler2D normalMap;
uniform sampler2D materialMap;
uniform sampler2D paintMap;
uniform sampler2D roughnessMap;
uniform sampler2D glowMap;
uniform vec3 slotDiffuse[4];
uniform vec3 slotFresnel[4];
uniform float slotGloss[4];
uniform vec3 glowColor;
uniform vec3 keyDirection;
uniform float added;
uniform float fill;
out vec4 colour;
${storedLight}

${reflecting}
void main() {
  vec2 at = layerAt.xy;
  float material = texture(materialMap, at).r;
  vec4 shares = clamp(1.0319 - 3.1915 * abs(material - vec4(0.0, 1.0, 2.0, 3.0) / 3.0), 0.0, 1.0);
  vec3 diffuse = vec3(0.0);
  vec3 fresnel = vec3(0.0);
  float gloss = 0.0;
  for (int i = 0; i < 4; i++) {
    float share = dot(shares, picking(i));
    diffuse += slotDiffuse[i] * share;
    fresnel += slotFresnel[i] * share;
    gloss += slotGloss[i] * share;
  }
  float painted = texture(paintMap, at).r;
  vec3 toEye = normalize(eye - point);
  vec3 face = normalize(outward);
  vec3 normal = detailedNormal(dot(face, toEye) < 0.0 ? -face : face, at, vec4(0.0));
  float facing = max(dot(normal, toEye), 0.0);
  float roughness = clamp(1.0 - texture(roughnessMap, at).r * gloss, 0.12, 1.0);
  vec3 light = sheen(fresnel, roughness, normal, toEye, keyDirection) * SUN_LIGHT * max(dot(normal, keyDirection), 0.0);
  light += surroundings(reflect(-toEye, normal), roughness) * mirrored(fresnel, roughness, facing);
  light += diffuse * painted * (1.0 - 0.75 * facing);
  light += pow(texture(glowMap, at).r, 2.4) * glowColor;
  vec3 shaded = mix(light / (1.01 - painted), light, shares.x);
  colour = vec4(encoded(shaded) * (added > 0.0 ? fill : 1.0), (1.0 - painted) * fill);
}`,
];

export const flareShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 glow;
layout(location = 2) in vec4 aim;
layout(location = 3) in vec4 turn;
layout(location = 4) in vec4 ride;
${ridden}
out vec2 at;
out vec3 hue;
out float away;
flat out float girth;
flat out int soft;

const float QUARTER_TURNS = 0.63661977;

void main() {
  at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  int part = int(ride.x);
  vec3 spot = riding(place.xyz, part);
  vec3 facing = part > 0 ? turnedBy(aim.xyz, part) : aim.xyz;
  float front = max(0.0, dot(normalize(eye - spot), facing));
  bool halo = ride.y > 0.5;
  float kept = halo ? front * front : 1.0;
  if (halo) spot += vec3(turn.xy, -turn.z) * kept * view;
  vec3 seen = view * (spot - eye);
  float ahead = asin(clamp(seen.z / length(seen), 0.0, 1.0)) * QUARTER_TURNS;
  float averted = aim.w > 0.0 ? 1.0 - front : front;
  hue = mix(glow.yzw, turn.xyz, averted * turn.w) * (1.0 - abs(aim.w) * averted) * ahead * ahead;
  soft = ride.w > 0.5 ? 2 : int(place.w < 0.0);
  if (ride.z > 0.5) {
    vec3 offset = (at.x - 0.5) * aim.xyz + (at.y - 0.5) * turn.xyz;
    seen += vec3(offset.xy, -offset.z);
    girth = min(length(aim.xyz), length(turn.xyz));
  } else {
    seen.xy += (at - 0.5) * vec2(abs(place.w), glow.x) * kept;
    girth = min(abs(place.w), glow.x) * kept;
  }
  away = seen.z;
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}`,
  `${common}
in vec2 at;
in vec3 hue;
in float away;
flat in float girth;
flat in int soft;
uniform float fill;
out vec4 colour;

${depthOf}
${cardGlowGlsl}

void main() {
  float sunk = away - depthAt(ivec2(gl_FragCoord.xy));
  if (soft == 1 && sunk > 0.0) discard;
  float deep = soft == 1 ? 0.0 : clamp(sunk / max(girth, 1e-6), 0.0, 1.0);
  float reach = min(length(2.0 * vec3(at - 0.5, deep)), 1.0);
  float glare = soft == 1 ? cardGlow(reach)
    : soft == 2 ? inversesqrt(reach + 0.1) - 0.953463
    : (1.0 / (reach + 0.001) - 0.999001) * 1.001;
  colour = vec4(hue * glare * fill, ${PLANE_COVER});
}`,
];

export const toneShaders: Shaders = [
  fullScreen,
  `${common}
${storedLight}
${film}
uniform sampler2D light;
out vec4 colour;

const float SAMPLES = ${LIGHT_SAMPLES}.0;
const float PLANE_COVER = ${PLANE_COVER};

void main() {
  vec4 here = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
  float hull = floor(here.a * SAMPLES + 0.25) / SAMPLES;
  float sheet = max(here.a - hull, 0.0) / PLANE_COVER;
  vec3 toned = encoded(film(decoded(here.rgb)));
  colour = vec4(toned, min(hull + sheet * max(toned.r, max(toned.g, toned.b)), 1.0));
}`,
];

const particleVertex = `${common}
layout(location = 0) in vec4 a0;
layout(location = 1) in vec4 a1;
layout(location = 2) in vec4 a2;
layout(location = 3) in vec4 a3;
layout(location = 4) in vec4 a4;
layout(location = 5) in vec4 a5;
layout(location = 6) in vec4 a6;
layout(location = 7) in vec4 a7;
layout(location = 8) in vec4 slot;
layout(location = 9) in vec4 burst0;
layout(location = 10) in vec4 burst1;
layout(location = 11) in vec4 burst2;
uniform float time;
uniform vec2 atlas;
uniform float loop;
uniform float drag;
uniform float turnBias;
out vec2 at;
out vec2 cells[2];
out float blend;
out float lived;

uint hash(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  return x ^ (x >> 16);
}

float draw(inout uint state) {
  state = hash(state);
  return float(state >> 8) / 16777215.0;
}

vec2 cellOf(float frame) {
  float row = min(atlas.y - 1.0, floor(frame / atlas.x));
  return vec2(min(atlas.x - 1.0, floor(frame - row * atlas.x)), row);
}

float burstAt(float spawn) {
  float period = burst0.x;
  if (period <= 0.0) return 1.0;
  float into = (mod(spawn, period) - (period - burst0.y)) / burst0.y;
  if (into < 0.0) return 0.0;
  float k = clamp(into, 0.0, 1.0) * 7.0;
  float samples[8] = float[8](burst0.z, burst0.w, burst1.x, burst1.y, burst1.z, burst1.w, burst2.x, burst2.y);
  int i = min(int(k), 6);
  return mix(samples[i], samples[i + 1], k - float(i));
}

void main() {
  at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float rate = a5.x;
  float since = time - slot.x / rate;
  float period = slot.y / rate;
  float cycle = floor(since / period);
  float age = since - cycle * period;
  uint state = hash(uint(slot.z) * 7919u + uint(slot.x)) ^ hash(uint(int(cycle) + 1048576));
  float life = mix(a5.y, a5.z, draw(state));
  lived = age / life;
  if (lived >= 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float phi = mix(a3.z, a3.w, draw(state));
  float theta = mix(a4.x, a4.y, draw(state));
  vec3 aim = vec3(sin(phi) * cos(theta), -cos(phi), sin(phi) * sin(theta));
  float speed = mix(a4.z, a4.w, draw(state));
  float travel = drag > 0.0 ? speed * (1.0 - exp(-drag * age)) / drag : speed * age;
  float reach = mix(a3.x, a3.y, draw(state)) + travel;
  float size = mix(mix(a5.w, a6.x, draw(state)), mix(a6.y, a6.z, draw(state)), lived);
  float turn = mix(a6.w, a7.x, draw(state)) + mix(a7.y, a7.z, draw(state)) * age + turnBias;
  if (draw(state) >= burstAt(time - age)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  mat3 basis = mat3(vec3(a0.w, a1.xy), vec3(a1.zw, a2.x), a2.yzw);
  vec3 seen = view * (a0.xyz + basis * (aim * reach) - eye);
  seen.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * ((at - 0.5) * size);
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
  float frames = atlas.x * atlas.y;
  float frame = lived * frames;
  float first = floor(frame);
  blend = fract(frame);
  cells[0] = cellOf(first);
  cells[1] = cellOf(loop > 0.0 ? mod(first + 1.0, frames) : min(first + 1.0, frames - 1.0));
}`;

export const particleOut = `
uniform float fill;
uniform float covers;
out vec4 colour;

void shine(vec3 light, float alpha) {
  colour = covers > 0.0
    ? vec4(0.0, 0.0, 0.0, max(light.r, max(light.g, light.b)) > 0.004 ? ${PLANE_COVER} : 0.0)
    : vec4(light, clamp(alpha, 0.0, 1.0)) * fill;
}
`;

export const fogShaders: Shaders = [
  particleVertex,
  `${common}
in vec2 at;
in vec2 cells[2];
in float blend;
in float lived;
uniform sampler2D flipbook;
uniform sampler2D ramp;
uniform sampler2D flow;
uniform sampler2D glow;
uniform vec2 atlas;
uniform vec4 look;
uniform vec3 glowLook;
uniform float brightness;
${particleOut}
const float CELL_EDGE = 0.02;

vec2 inCell(vec2 uv, vec2 cell) {
  return (cell + mix(vec2(CELL_EDGE), vec2(1.0 - CELL_EDGE), clamp(uv, 0.0, 1.0))) / atlas;
}

${storedLight}
float remap(float value, float low, float high) {
  float span = high - low;
  return clamp((value - low) / (abs(span) < 1e-6 ? 1e-6 : span), 0.0, 1.0);
}

void main() {
  vec2 uv = vec2(at.x, 1.0 - at.y);
  vec2 shiftA = vec2(0.0);
  vec2 shiftB = vec2(0.0);
  if (look.z > 0.0) {
    shiftA = (texture(flow, inCell(uv, cells[0])).xy * 2.0 - 1.0) * blend * look.z;
    shiftB = (texture(flow, inCell(uv, cells[1])).xy * 2.0 - 1.0) * (1.0 - blend) * look.z;
  }
  vec2 heat = mix(
    texture(flipbook, inCell(uv - shiftA, cells[0])).ra,
    texture(flipbook, inCell(uv + shiftB, cells[1])).ra,
    blend
  );
  if (heat.y <= 0.0) discard;
  heat.x = decoded(vec3(heat.x)).x;
  vec4 hue = texture(ramp, vec2(remap(heat.x, look.x, look.y), lived));
  vec3 light = decoded(hue.rgb) * brightness;
  if (glowLook.z > 0.0)
    light += texture(glow, vec2(remap(heat.x, glowLook.x, glowLook.y), lived)).rgb * glowLook.z;
  float alpha = clamp(heat.y * hue.a * look.w, 0.0, 1.0);
  shine(encoded(light) * alpha, alpha);
}`,
];

export const maskShaders: Shaders = [
  particleVertex,
  `${common}
in vec2 at;
in float lived;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform vec4 colours[8];
uniform float time;
${particleOut}
void main() {
  vec2 uv = vec2(at.x, 1.0 - at.y);
  float midpoint = colours[7].x;
  vec4 tint = lived > midpoint
    ? mix(colours[1], colours[2], clamp((lived - midpoint) / (1.0 - midpoint), 0.0, 1.0))
    : mix(colours[0], colours[1], clamp(lived / midpoint, 0.0, 1.0));
  tint *= colours[3];
  vec4 texel = texture(layer1, colours[4].xy * uv + colours[4].zw + time * colours[6].xy)
    * texture(layer2, colours[5].xy * uv + colours[5].zw + time * colours[6].zw)
    * texture(mask, uv);
  float opacity = texel.a * tint.a;
  shine(texel.rgb * tint.rgb * texel.a, opacity * colours[7].z);
}`,
];

const boosterLight = `
const float BOOSTER_ALWAYS_ON = ${BOOSTER_ALWAYS_ON.toFixed(1)};
const float BOOSTER_WARP = ${BOOSTER_WARP.toFixed(1)};
uniform vec3 centre;
uniform float size;
uniform float warp;
uniform float throttle;
uniform float time;
uniform float fill;
${spinOf(MAX_LIGHT_BONES)}
float boosterIntensity() {
  return mix(BOOSTER_ALWAYS_ON, BOOSTER_WARP, max(warp, throttle));
}
vec3 riding(vec3 point, int follows) {
  return follows > 0 ? (placedBy(point * size + centre, follows) - centre) / size : point;
}
${storedLight}`;

export const boosterSpriteShaders: Shaders = [
  `${common}
${boosterLight}
layout(location = 0) in vec4 a0;
layout(location = 1) in vec4 a1;
uniform vec4 glowColor[2];
uniform vec4 haloColor[2];
uniform vec4 glowNoise[32];
uniform sampler2D depth;
uniform vec2 pixel;
out vec2 at;
out vec3 hue;
float tap(vec2 uv, float far) {
  return texture(depth, uv).r >= far ? 1.0 : 0.0;
}
float bytes(float value) {
  return floor(clamp(value, 0.0, 1.0) * 255.0 + 0.5) / 255.0;
}
vec4 bytes(vec4 value) {
  return floor(clamp(value, 0.0, 1.0) * 255.0 + 0.5) / 255.0;
}
float noiseAt(float u) {
  float texel = fract(u) * 128.0 - 0.5;
  int below = int(floor(texel));
  float t = texel - float(below);
  int a = (below + 128) % 128;
  int b = (below + 129) % 128;
  return mix(dot(glowNoise[a / 4], picking(a % 4)), dot(glowNoise[b / 4], picking(b % 4)), t);
}
void main() {
  vec3 point = riding(a0.xyz, int(a1.w));
  vec3 seen = view * (point - eye);
  float gain = bytes(min(boosterIntensity(), 1.0));
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) - 0.5;
  vec3 placed = seen + vec3(corner * vec2(a0.w, a1.x) * min(boosterIntensity(), 1.0), 0.0);
  gl_Position = vec4(placed.xy * FOCAL * screenShape, placed.z - 0.1, placed.z);
  at = corner + 0.5;
  float halo = a1.z;
  float facing = view[2][2];
  float fade = a1.y < 1.0 ? 1.0 : facing * facing;
  vec4 colour = halo > 0.5 ? haloColor[0] : glowColor[0];
  vec4 warpColour = halo > 0.5 ? haloColor[1] : glowColor[1];
  vec3 tint = mix(bytes(colour).rgb, bytes(warpColour).rgb, bytes(warp));
  float flicker = noiseAt(time * 0.5 + a1.y) * 0.2 + 0.8;
  vec4 middle = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
  vec2 uv = middle.xy / middle.w * 0.5 + 0.5;
  float far = (middle.z / middle.w) * 0.5 + 0.5;
  float open = seen.z > 0.1
    ? (3.0 * tap(uv, far) + tap(uv + vec2(-2.0, -2.0) * pixel, far) + tap(uv + vec2(2.0, -2.0) * pixel, far)
      + tap(uv + vec2(-2.0, 2.0) * pixel, far) + tap(uv + vec2(2.0, 2.0) * pixel, far)) / 7.0
    : 0.0;
  hue = fade * tint * gain * flicker * open * 4.0;
}`,
  `${common}
${boosterLight}
in vec2 at;
in vec3 hue;
uniform sampler2D sprite;
out vec4 colour;
void main() {
  vec3 shape = decoded(texture(sprite, at).rgb);
  colour = vec4(encoded(shape * hue) * fill, 0.0);
}`,
];

const flameVertex = `${common}
${boosterLight}
layout(location = 0) in vec4 a0;
layout(location = 1) in vec4 a1;
layout(location = 2) in vec4 a2;
layout(location = 3) in vec4 a3;
uniform vec3 scale;
const int BOX[36] = int[36](0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11,
  12, 13, 14, 12, 14, 15, 16, 17, 18, 16, 18, 19, 20, 21, 22, 20, 22, 23);
const vec3 CORNERS[24] = vec3[24](
  vec3(-1, -1, 0), vec3(1, -1, 0), vec3(1, 1, 0), vec3(-1, 1, 0),
  vec3(-1, -1, -1), vec3(-1, 1, -1), vec3(1, 1, -1), vec3(1, -1, -1),
  vec3(-1, -1, 0), vec3(-1, 1, 0), vec3(-1, 1, -1), vec3(-1, -1, -1),
  vec3(1, -1, 0), vec3(1, -1, -1), vec3(1, 1, -1), vec3(1, 1, 0),
  vec3(-1, -1, 0), vec3(-1, -1, -1), vec3(1, -1, -1), vec3(1, -1, 0),
  vec3(-1, 1, 0), vec3(1, 1, 0), vec3(1, 1, -1), vec3(-1, 1, -1));
out vec3 inBox;
flat out vec3 eyeInBox;
flat out vec3 cell;
void main() {
  int follows = int(a3.z);
  vec3 across = vec3(a0.w, a1.xy) * scale.x;
  vec3 up = vec3(a1.zw, a2.x) * scale.y;
  vec3 along = a2.yzw * scale.z * (0.5 + 0.5 * clamp(boosterIntensity(), 0.0, 1.0));
  vec3 origin = a0.xyz;
  if (follows > 0) {
    origin = riding(origin, follows);
    across = turnedBy(across, follows);
    up = turnedBy(up, follows);
    along = turnedBy(along, follows);
  }
  mat3 frame = mat3(across, up, along);
  inBox = CORNERS[BOX[gl_VertexID]];
  eyeInBox = inverse(frame) * (eye - origin);
  cell = a3.xyw;
  gl_Position = project(origin + frame * inBox);
}`;

const flameWalk = `
in vec3 inBox;
flat in vec3 eyeInBox;
flat in vec3 cell;
uniform sampler2D shape;
uniform sampler2D gradient;
uniform vec3 scale;
uniform vec2 atlas;
out vec4 colour;
vec3 walk(out int steps, out vec3 through) {
  vec3 ray = inBox - eyeInBox;
  vec3 wall = vec3(ray.x >= 0.0 ? 1.0 : -1.0, ray.y >= 0.0 ? 1.0 : -1.0, ray.z >= 0.0 ? 0.0 : -1.0);
  vec3 reach = (wall - eyeInBox) / ray;
  vec3 leaving = eyeInBox + ray * min(reach.x, min(reach.y, reach.z));
  through = leaving - inBox;
  steps = max(int(min(length(through * vec3(1.0, 1.0, 2.0)), 1.0) * 16.0), 2);
  return through / float(steps - 1);
}
vec4 flameAt(vec3 at, sampler2D ramps, float index) {
  float row = (warp > 0.0 ? 0.5625 : 0.0625) + 0.375 * clamp(boosterIntensity() * 0.5, 0.0, 1.0);
  vec4 ramp = textureLod(ramps, vec2(-at.z, row), 0.0);
  ramp.rgb = decoded(ramp.rgb);
  if (ramp.a <= 0.0 || all(lessThanEqual(ramp.rgb, vec3(0.0)))) return vec4(0.0);
  vec2 uv = at.xy / ramp.a * 0.5 + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec4(0.0);
  vec2 cellScale = vec2(1.0, (atlas.x / atlas.y - 1.0) / atlas.x);
  vec2 cellOffset = vec2(0.0, index / atlas.y + 0.5 / atlas.x);
  vec4 cut = textureLod(shape, uv * cellScale + cellOffset, 0.1 / ramp.a / ramp.a);
  cut.rgb = decoded(cut.rgb);
  return ramp * cut;
}
vec4 flameLight(vec4 sum, vec3 through, int steps) {
  float on = clamp((boosterIntensity() - 0.01) * 50.0, 0.0, 1.0);
  vec4 lit = sum * (length(through * scale) * 0.6666667 / float(steps)) * on * on * (3.0 - 2.0 * on);
  return vec4(encoded(lit.rgb) * fill, 0.0);
}`;

export const boosterFlameShaders: Shaders = [
  flameVertex,
  `${common}
${boosterLight}
${flameWalk}
uniform vec4 colors[2];
uniform vec2 noise[2];
uniform vec3 flameNoise[32];
vec3 noiseAt(float w) {
  float texel = fract(w) * 32.0 - 0.5;
  int below = int(floor(texel));
  float t = texel - float(below);
  return mix(flameNoise[(below + 32) % 32], flameNoise[(below + 33) % 32], t);
}
void main() {
  int steps;
  vec3 through;
  vec3 stride = walk(steps, through);
  if (dot(through, through) < 0.00001) discard;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= steps) break;
    sum += flameAt(inBox + stride * float(i), gradient, cell.x);
  }
  vec2 drift = mix(noise[0], noise[1], warp);
  float w = drift.x * scale.z * 0.125 + drift.y * time + cell.y;
  vec4 flicker = vec4(noiseAt(w), 1.0) * 1.2 + 0.3;
  colour = flameLight(flicker * sum * mix(colors[0], colors[1], warp) * 2.0, through, steps);
}`,
];

export const closeFlameShaders: Shaders = [
  flameVertex,
  `${common}
${boosterLight}
${flameWalk}
uniform sampler2D closeGradient;
uniform mediump sampler3D closeNoise;
uniform vec3 frequencies[2];
uniform vec4 colors[4];
uniform vec2 speeds[2];
uniform vec3 starts[4];
uniform vec3 ends[4];
vec3 stirred(vec3 at, vec3 frequency, int octave) {
  float speed = mix(speeds[octave].x, speeds[octave].y, warp);
  vec3 where = at * scale * frequency;
  where.z = where.z * at.z * at.z + speed * time + cell.y;
  vec3 start = mix(starts[octave * 2], starts[octave * 2 + 1], warp);
  vec3 end = mix(ends[octave * 2], ends[octave * 2 + 1], warp);
  return at + (textureLod(closeNoise, where, 0.0).rgb - 0.5) * mix(start, end, -at.z);
}
void main() {
  int steps;
  vec3 through;
  vec3 stride = walk(steps, through);
  if (dot(through, through) < 0.00001) discard;
  vec3 frequency = mix(frequencies[0], frequencies[1], warp);
  vec4 inner = mix(colors[0], colors[1], warp);
  vec4 outer = mix(colors[2], colors[3], warp);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= steps) break;
    vec3 at = inBox + stride * float(i);
    sum += flameAt(stirred(at, frequency, 0), gradient, cell.x) * inner;
    sum += flameAt(stirred(at, frequency, 1), closeGradient, cell.z) * outer;
  }
  colour = flameLight(sum, through, steps);
}`,
];
