import { common, edgeLight, effectShaders, type Shaders } from './shaders.ts';

const encoding = `
vec3 encoded(vec3 light) {
  light = max(light, vec3(1e-35));
  return mix(pow(light, vec3(1.0 / 2.4)) * 1.055 - 0.055, light * 12.92, lessThan(light, vec3(0.003131)));
}`;

export const twoColorShaders: Shaders = [
  effectShaders[0],
  `${common}
in vec3 point;
in vec2 maskAt;
uniform vec4 inner;
uniform vec4 outer;
uniform float fill;
uniform float cover;
out vec4 colour;

${encoding}

void main() {
  vec3 seen = view * (point - eye);
  float ahead = asin(clamp(seen.z / length(seen), 0.0, 1.0)) * 0.31831;
  float reach = length(2.0 * (maskAt - 0.5));
  float glare = (1.0 / (min(reach, 1.0) + 0.001) - 0.999001) * 1.001;
  vec4 hue = mix(inner, outer, reach * 1.414214) * glare * glare * ahead * ahead;
  colour = vec4(encoded(hue.rgb) * fill, cover);
}`,
];

export const hazeShaders: Shaders = [
  effectShaders[0],
  `${common}
in vec3 point;
uniform mat3 frame;
uniform vec3 origin;
uniform vec4 inner;
uniform vec4 outer;
uniform vec4 haze;
uniform float fill;
uniform float cover;
uniform float darken;
out vec4 colour;

void main() {
  mat3 toBox = inverse(frame) * haze.w;
  vec3 from = toBox * (eye - origin);
  vec3 along = normalize(toBox * (point - origin) - from);
  float middle = dot(from, along);
  float inside = middle * middle - dot(from, from) + 0.25;
  if (inside < 0.0) discard;
  float thick = min(pow(2.0 * sqrt(inside), haze.x), 1.0);
  vec4 shade = clamp(thick * mix(inner, outer, pow(1.0 - thick, haze.z)), 0.0, 1.0) * haze.y;
  float kept = darken < 0.0 ? 1.0 : clamp(shade.a, 0.0, 1.0);
  colour = darken > 0.0
    ? vec4(0.0, 0.0, 0.0, kept * fill)
    : vec4(shade.rgb * kept * fill, cover);
}`,
];

export const motionShaders: Shaders = [
  effectShaders[0],
  `${common}
in vec3 point;
in vec3 outward;
in vec4 layerAt;
in vec2 maskAt;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform sampler2D flipbook;
uniform sampler2D ramp;
uniform sampler2D flow;
uniform vec4 atlas;
uniform vec4 colors;
uniform float clock;
uniform float interpolate;
uniform float ramped;
uniform float fill;
uniform float cover;
uniform float darken;
uniform float blended;
${edgeLight}
out vec4 colour;

vec3 linear(vec3 stored) {
  return mix(pow((stored + 0.055) / 1.055, vec3(2.4)), stored / 12.92, lessThanEqual(stored, vec3(0.04045)));
}

${encoding}

vec2 cell(float frame, vec2 uv) {
  float row = min(atlas.y - 1.0, floor(frame / atlas.x));
  float column = min(atlas.x - 1.0, floor(frame - row * atlas.x));
  return (clamp(uv, 0.0, 1.0) + vec2(column, row)) / atlas.xy;
}

void main() {
  vec2 uv = maskAt;
  float total = atlas.x * atlas.y;
  float position = fract(clock / atlas.z) * total;
  float frame = floor(position);
  float between = fract(position);
  bool looped = atlas.w > 0.0;
  float next = frame + 1.0;
  next = looped ? (next >= total ? 0.0 : next) : min(next, total - 1.0);
  if (!looped && clock >= atlas.z) {
    frame = total - 1.0;
    next = frame;
  }
  vec2 dx = dFdx(uv) / atlas.xy;
  vec2 dy = dFdy(uv) / atlas.xy;
  vec4 texel;
  if (interpolate > 0.5) {
    vec2 shiftA = vec2(0.0);
    vec2 shiftB = vec2(0.0);
    if (colors.w > 0.0) {
      shiftA = (textureGrad(flow, cell(frame, uv), dx, dy).xy * 2.0 - 1.0) * between * colors.w;
      shiftB = (textureGrad(flow, cell(next, uv), dx, dy).xy * 2.0 - 1.0) * (1.0 - between) * colors.w;
    }
    texel = mix(
      textureGrad(flipbook, cell(frame, uv - shiftA), dx, dy),
      textureGrad(flipbook, cell(next, uv + shiftB), dx, dy),
      between
    );
  } else {
    texel = textureGrad(flipbook, cell(frame, uv), dx, dy);
  }
  texel.rgb = linear(texel.rgb);
  vec4 shade = vec4(texel.rgb * colors.z, texel.a);
  if (ramped > 0.5) {
    float span = colors.y - colors.x;
    float heat = clamp((texel.r - colors.x) / (abs(span) < 1e-6 ? 1e-6 : span), 0.0, 1.0);
    vec2 size = vec2(textureSize(ramp, 0));
    vec2 at = vec2(clamp(heat, 0.5 / size.x, 1.0 - 0.5 / size.x), 0.5 / size.y);
    vec4 hue = textureLod(ramp, at, 0.0);
    shade = vec4(linear(hue.rgb) * colors.z, texel.a * hue.a);
  }
  shade.a = clamp(shade.a * edgeLight(normalize(eye - point), normalize(outward)), 0.0, 1.0);
  shade *= texture(mask, maskAt) * texture(layer1, layerAt.xy) * texture(layer2, layerAt.zw);
  float kept = blended > 0.5 ? clamp(shade.a, 0.0, 1.0) : 1.0;
  colour = darken > 0.0
    ? vec4(0.0, 0.0, 0.0, kept * fill)
    : vec4(encoded(shade.rgb) * kept * fill, cover);
}`,
];
