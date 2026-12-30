import { SHIELD_CONSTANTS, ARMOR_CONSTANTS, VOLUME_CONSTANTS } from './moduleShaderNames.ts';
import { common, edgeLight, PLANE_COVER, spin, storedLight, type Shaders } from './shaders.ts';

const constants = (names: readonly string[]) => `uniform vec4 constants[${names.length}];
${names.map((name, i) => `#define ${name} constants[${i}]`).join('\n')}
`;

export const overHull = `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
${spin}
uniform vec3 centre;
uniform float size;
uniform float radius;
out vec3 object;
out vec3 point;
out vec3 outward;
out vec2 at;
void main() {
  object = position / radius;
  point = (placed(position) - centre) / size;
  outward = turned(normal);
  at = uv;
  gl_Position = project(point);
}`;

const sampling = `
precision highp sampler3D;
uniform sampler3D noise;
uniform sampler2D ramp;
uniform float time;
uniform float fill;
out vec4 colour;
`;

export const overlayShaders: Shaders = [
  overHull,
  `${common}
in vec3 object;
in vec3 point;
in vec3 outward;
${sampling}
${constants(VOLUME_CONSTANTS)}
${edgeLight}

void main() {
  vec3 first = fract(Layer1Scroll.x * time) + Layer1Scroll.yzw + object * Layer1Transform.x + Layer1Transform.yzw;
  vec3 second = fract(Layer2Scroll.x * time) + Layer2Scroll.yzw + object * Layer2Transform.x + Layer2Transform.yzw;
  float density = texture(noise, first).r * texture(noise, second).g;
  vec2 along = length(object - Layer3Center.xyz) * Layer3Transform.xy + Layer3Transform.zw;
  vec4 beat = texture(ramp, along + fract(Layer3Scroll.xy * time) + Layer3Scroll.zw, SHARPER);
  vec3 light = beat.rgb * density * BaseColor.rgb + beat.a * FxColor.rgb;
  float edge = edgeBy(normalize(eye - point), normalize(outward), FresnelFactors.xyz);
  colour = vec4(max(light * edge, 0.0) * fill, 0.0);
}`,
];

export const armorShaders: Shaders = [
  overHull,
  `${common}
in vec3 object;
in vec3 point;
in vec3 outward;
in vec2 at;
${sampling}
${constants(ARMOR_CONSTANTS)}
${edgeLight}
${storedLight}

void main() {
  vec2 moved = fract(ArmorHardenerTransform.zw * time);
  float density = texture(noise, object * ArmorHardenerTransform.x + moved.x).r
    * texture(noise, object * ArmorHardenerTransform.y + moved.y).g;
  vec4 slid = at.xyxy * ArmorHardenerGradientTransform.xxyy + fract(ArmorHardenerGradientTransform.zzww * time);
  vec3 light = ArmorHardenerColor.rgb * density
    * texture(ramp, slid.xy, SHARPER).rgb * texture(ramp, slid.zw, SHARPER).rgb;
  float edge = edgeBy(normalize(eye - point), normalize(outward), FresnelFactors.xyz);
  colour = vec4(encoded(light * edge * fill), 0.0);
}`,
];

export const SHIELD_RINGS = 32;
export const SHIELD_SIDES = 64;

export const shieldShaders: Shaders = [
  `${common}
uniform vec3 centre;
uniform float size;
uniform vec3 middle;
uniform vec3 radii;
uniform float radius;
out vec3 object;
out vec3 point;
out vec3 outward;
void main() {
  float down = float(gl_InstanceID + (gl_VertexID & 1)) * ${(Math.PI / SHIELD_RINGS).toFixed(8)};
  float round = float(gl_VertexID >> 1) * ${((2 * Math.PI) / SHIELD_SIDES).toFixed(8)};
  vec3 place = vec3(sin(down) * sin(round), cos(down), sin(down) * cos(round)) * radii + middle;
  object = place / radius;
  outward = normalize(place / (radii * radii));
  point = (place - centre) / size;
  gl_Position = project(point);
}`,
  `${common}
in vec3 object;
in vec3 point;
in vec3 outward;
${sampling}
${constants(SHIELD_CONSTANTS)}
uniform vec2 kicks;
const float RUNNING = 0.1;
const float FULLY_COVERED = 32.0;

vec3 slid(vec4 layer) {
  return object * layer.w + fract(layer.xyz * time);
}

vec2 beating(vec3 from, vec4 beat) {
  return length(object - from) * beat.xy + fract(beat.zw * time);
}

void main() {
  float boost = texture(noise, slid(ShieldLayer1Transform3D)).r
    * texture(noise, slid(ShieldLayer2Transform3D)).g
    * texture(ramp, beating(ShieldBoostingCenter.xyz, ShieldBoostingTransform), SHARPER).r;
  float harden = texture(noise, slid(ShieldLayer3Transform3D)).b
    * texture(ramp, beating(ShieldHardeningCenter.xyz, ShieldHardeningTransform), SHARPER).g;
  float level = boost * kicks.x * ShieldColorIntensity.w + harden * kicks.y * ShieldColorIntensity.z;
  float facing = pow(abs(dot(normalize(eye - point), normalize(outward))), ShieldFresnel.x);
  vec3 light = FullShieldColor.rgb * (level * facing * RUNNING * fill);
  colour = vec4(light, ${PLANE_COVER} * min(max(light.r, max(light.g, light.b)) * FULLY_COVERED, 1.0));
}`,
];
