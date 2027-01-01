import { common, PLANE_COVER, storedLight, type Shaders } from './shaders.ts';

const seenFrom = `
uniform float size;
vec4 clipped(vec3 metres) {
  return project(metres / size);
}
`;

export const missileShaders: Shaders = [
  `${common}
${seenFrom}
uniform vec3 tail;
uniform vec3 across;
uniform vec3 up;
uniform vec3 forward;
uniform vec2 body;
out vec3 at;

void main() {
  int bit = 1 << gl_VertexID;
  vec3 corner = vec3(notEqual(ivec3(0x287a, 0x02af, 0x31e3) & bit, ivec3(0))) - vec3(0.5, 0.5, 0.0);
  at = tail + (across * corner.x + up * corner.y) * body.x + forward * corner.z * body.y;
  gl_Position = clipped(at);
}`,
  `${common}
uniform float size;
in vec3 at;
uniform vec3 tail;
uniform vec3 across;
uniform vec3 up;
uniform vec3 forward;
uniform vec2 body;
uniform vec3 keyDirection;
uniform sampler2D skin;
uniform float fill;
out vec4 colour;
const float LEAST_LIGHT = 0.15;

void main() {
  float radius = body.x * 0.5;
  vec3 ray = normalize(at - eye * size);
  vec3 nearest = at - ray * body.y;
  vec3 middle = tail + forward * body.y * 0.5;
  vec3 off = nearest - middle;
  float along = dot(ray, forward);
  vec3 rayOut = ray - along * forward;
  vec3 offOut = off - dot(off, forward) * forward;
  float square = dot(rayOut, rayOut);
  float halfway = dot(rayOut, offOut) / square;
  float inside = halfway * halfway - (dot(offOut, offOut) - radius * radius) / square;
  if (inside < 0.0) discard;
  vec3 hit = nearest + (-sqrt(inside) - halfway) * ray;
  vec3 nose = tail + forward * (body.y - radius);
  vec3 toNose = nearest - nose;
  float ahead = dot(ray, toNose);
  if (ahead * ahead - dot(toNose, toNose) + radius * radius < 0.0 && dot(forward, hit - nose) > 0.0) discard;
  vec3 spot = hit - tail;
  float run = dot(spot, forward);
  if (run < 0.0) discard;
  float round = atan(dot(spot, up), dot(spot, across)) / 6.2831853 + 0.5;
  vec3 normal = normalize(spot - run * forward);
  float light = clamp(dot(normal, keyDirection), 0.0, 1.0) + LEAST_LIGHT;
  colour = vec4(texture(skin, vec2(clamp(run / body.y, 0.0, 1.0), round), SHARPER).rgb * light * fill, fill);
}`,
];

export const missileLightShaders: Shaders = [
  `${common}
${seenFrom}
uniform vec3 spot;
uniform vec2 scale;
uniform vec3 blink;
uniform float time;
uniform float aspect;
uniform sampler2D noise;
out vec2 uv;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float beat = time * blink.x;
  float level = textureLod(noise, vec2(beat, 0.0), 1.0).r + textureLod(noise, vec2(beat, 1.0), 0.0).r * 0.5;
  vec4 place = clipped(spot);
  float wide = mix(scale.x, scale.y, level * 0.666667) / (abs(place.w * size / blink.z) + 1.0);
  place.xy += (corner - 0.5) * wide * lens * vec2(1.0, blink.y * aspect) * place.w;
  uv = corner;
  gl_Position = place;
}`,
  `${common}
in vec2 uv;
uniform sampler2D glow;
uniform vec3 color;
uniform float fill;
out vec4 colour;

void main() {
  colour = vec4(texture(glow, uv, SHARPER).rgb * color * fill, 0.0);
}`,
];

export const trailShaders: Shaders = [
  `${common}
${seenFrom}
precision highp sampler3D;
layout(location = 0) in vec4 born;
layout(location = 1) in vec4 thrown;
uniform vec3 centre;
uniform float time;
uniform vec2 life;
uniform vec4 sizes;
uniform vec4 colors[4];
uniform float bend;
uniform float tile;
uniform float spin;
uniform float drag;
uniform float fall;
uniform vec2 swirl;
uniform vec2 pixels;
uniform sampler3D clouds;
out vec2 uv;
out vec4 tint;
const float TILES = 8.0;
const float SWIRL_LENGTH = 4096.0;
const float SWIRL_PACE = 0.05 / 32.0;
const float SEEDS = 65535.0;

vec3 swirling(vec3 metres) {
  vec3 at = metres * swirl.y / SWIRL_LENGTH + textureLod(clouds, vec3(0.0, 0.0, born.w * SWIRL_PACE), 0.0).xyz;
  vec3 whole = textureLod(clouds, at, 0.0).xyz - 0.5;
  whole += (textureLod(clouds, at.zyx * 2.0, 0.0).xyz - 0.5) * 0.5;
  return whole + (textureLod(clouds, at * 4.0, 0.0).xyz - 0.5) * 0.25;
}

vec3 travelled(float age) {
  vec3 pull = swirling(born.xyz + centre) * swirl.x + vec3(0.0, fall, 0.0);
  if (drag <= 0.0) return thrown.xyz * age + pull * age * age * 0.5;
  vec3 steady = pull / drag;
  return steady * age + (thrown.xyz - steady) * (1.0 - exp(-drag * age)) / drag;
}

vec4 aged(float at) {
  if (at <= 0.333) return mix(colors[0], colors[1], at * 3.003003);
  if (at <= 0.666) return mix(colors[1], colors[2], at * 3.003003 - 1.0);
  return mix(colors[2], colors[3], at * 2.994012 - 1.994012);
}

void main() {
  float age = time - born.w;
  float share = age / mix(life.x, life.y, thrown.w);
  if (share < 0.0 || share >= 1.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  float left = 1.0 - share;
  float across = left * left * sizes.x + 2.0 * share * left * sizes.y + share * share * sizes.z;
  float reach = across * (1.0 + sizes.w * thrown.w) * 0.25;
  float seed = thrown.w * SEEDS;
  float angle = seed * 0.000096 + spin * age * (fract(seed * 0.000153) > 0.5 ? 1.0 : -1.0);
  vec2 turned = vec2(
    corner.x * cos(angle) - corner.y * sin(angle),
    corner.x * sin(angle) + corner.y * cos(angle)
  );
  vec3 seen = view * ((born.xyz + travelled(age)) / size - eye);
  float depth = seen.z * size;
  seen.xy += turned * reach / size;
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
  uv = vec2((tile + corner.x * 0.5 + 0.5) / TILES, corner.y * 0.5 + 0.5);
  vec4 hue = aged(pow(share, bend));
  float seenAt = clamp(reach / max(depth, 0.001) * min(pixels.x, pixels.y) * lens * 0.5, 0.0, 1.0);
  tint = vec4(hue.rgb * hue.a, hue.a) * seenAt;
}`,
  `${common}
${storedLight}
in vec2 uv;
in vec4 tint;
uniform sampler2D atlas;
uniform float fill;
uniform float covers;
out vec4 colour;

void main() {
  vec4 texel = texture(atlas, uv, SHARPER);
  vec4 lit = vec4(decoded(texel.rgb), texel.a) * tint;
  colour = vec4(encoded(lit.rgb), lit.a) * fill;
  if (covers > 0.0) colour = vec4(0.0, 0.0, 0.0, max(colour.r, max(colour.g, colour.b)) > 0.004 ? ${PLANE_COVER} : 0.0);
}`,
];

export const MISSILE_SHADERS = [missileShaders, missileLightShaders, trailShaders];
