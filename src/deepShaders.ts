import { common, edgeLight, effectShaders, type Shaders } from './shaders.ts';

export const cubeShaders: Shaders = [
  effectShaders[0],
  `${common}
in vec3 outward;
in vec4 layerAt;
in vec2 maskAt;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform samplerCube cube;
uniform vec3 tint;
uniform float alpha;
uniform vec3 warp;
uniform float blended;
uniform float darken;
uniform float fill;
uniform float cover;
out vec4 colour;

void main() {
  vec4 map = texture(layer1, layerAt.xy, SHARPER) * texture(layer2, layerAt.zw, SHARPER) * texture(mask, maskAt, SHARPER);
  vec3 forward = vec3(view[0][2], view[1][2], view[2][2]);
  vec3 bent = normalize(map.rgb * warp + outward);
  vec3 shone = texture(cube, reflect(forward, bent)).rgb * tint;
  float kept = blended > 0.5 ? clamp(map.a * alpha, 0.0, 1.0) : 1.0;
  colour = darken > 0.0
    ? vec4(0.0, 0.0, 0.0, kept * fill)
    : vec4(shone * kept * fill, cover);
}`,
];

export const volumeShaders: Shaders = [
  effectShaders[0],
  `${common}
precision highp sampler3D;
in vec3 point;
in vec3 outward;
in vec3 object;
uniform sampler2D mask;
uniform sampler3D noise;
uniform vec4 transforms[3];
uniform vec4 tint[2];
uniform vec4 scrolls[3];
uniform vec3 center;
uniform float around;
uniform float size;
uniform float clock;
uniform float fill;
uniform float cover;
in vec2 maskUv;
${edgeLight}
out vec4 colour;

float sampled(int i, vec3 at) {
  vec3 to = vec3(fract(scrolls[i].x * clock)) + scrolls[i].yzw + at * transforms[i].x + transforms[i].yzw;
  vec2 both = texture(noise, to).rg;
  return i == 0 ? both.r : both.g;
}

void main() {
  vec3 at = object * size;
  vec2 along = around > 0.5 ? vec2(length(at - center)) : maskUv;
  vec2 to = along * transforms[2].xy + transforms[2].zw + fract(scrolls[2].xy * clock) + scrolls[2].zw;
  vec4 ramp = texture(mask, to, SHARPER);
  float density = sampled(0, at) * sampled(1, at);
  vec4 shone = vec4(ramp.rgb, 1.0) * density * tint[0] + ramp.a * tint[1];
  colour = vec4(shone.rgb * edgeLight(normalize(eye - point), normalize(outward)) * fill, cover);
}`,
];
