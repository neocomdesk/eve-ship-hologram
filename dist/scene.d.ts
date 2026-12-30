import type { Ghost } from './ghost.js';
import type { SkinTransition } from './skinSwitch.js';
import type { Eye } from './camera.js';
import type { ActiveModule } from './moduleLooks.js';
import type { Files } from './load.js';
import type { Logos } from './banners.js';
import type { Arms, MissileSpeeds } from './modules.js';
import type { LoadedTurret, PlacedTurrets } from './turretLoad.js';
import { type IdlePose, type Skin } from './skin.js';
import { type SunPosition } from './sun.js';
import { type StanceEntry, type StanceKind, type WarpKind } from './stances.js';
export declare const SCENE_SHADERS: readonly [import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, readonly [`#version 300 es
precision highp float;
precision highp int;

uniform vec3 eye;
uniform mat3 view;
uniform vec2 screenShape;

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

layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
layout(location = 3) in float ride;
${string}
out vec3 point;
out vec3 facing;
out vec2 at;
void main() {
  int part = int(ride);
  point = riding(position, part);
  facing = part > 0 ? turnedBy(normal, part) : normal;
  at = uv;
  gl_Position = project(point);
}`, "#version 300 es\nprecision highp float;\nprecision highp int;\n\nuniform vec3 eye;\nuniform mat3 view;\nuniform vec2 screenShape;\n\nconst float FOCAL = 1.762;\nconst float SHARPER = -1.0;\nconst float SHOULDER = 4.5;\nconst float SHOULDER_STRAIGHT = 0.2;\n\nvec3 shoulder(vec3 light) {\n  vec3 curved = pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec3 unshoulder(vec3 colour) {\n  vec3 curved = pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec4 picking(int i) {\n  return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));\n}\n\nvec4 project(vec3 point) {\n  vec3 seen = view * (point - eye);\n  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);\n}\n\nin vec3 point;\nin vec3 facing;\nin vec2 at;\nuniform sampler2D layer1;\nuniform sampler2D layer2;\nuniform sampler2D mask;\nuniform sampler2D image;\nuniform vec4 layer1Transform;\nuniform vec4 layer2Transform;\nuniform vec4 scrolled;\nuniform vec3 tint;\nuniform float cover;\nuniform float fill;\nout vec4 colour;\n\nvoid main() {\n  float toward = dot(normalize(eye - point), normalize(facing));\n  bool outer = toward >= 0.0;\n  vec2 one = at * layer1Transform.xy + layer1Transform.zw;\n  vec2 two = at * layer2Transform.xy + layer2Transform.zw;\n  vec2 read = at;\n  if (!outer) {\n    one.x = 1.0 - one.x;\n    two.x = 1.0 - two.x;\n    read.x = 1.0 - read.x;\n  }\n  vec4 first = texture(layer1, one + scrolled.xy);\n  vec4 second = texture(layer2, two + scrolled.zw);\n  vec4 logo = texture(image, read);\n  float rim = 1.0 - min(abs(toward), 1.0);\n  vec3 light = first.rgb * second.rgb * texture(mask, read).rgb * logo.rgb * (rim * rim + 1.0) * tint;\n  colour = vec4(light * first.a * second.a * logo.a * fill, cover);\n}"], import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./gl.ts").Shaders, import("./gl.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, readonly [string, "#version 300 es\nprecision highp float;\nprecision highp int;\n\nuniform vec3 eye;\nuniform mat3 view;\nuniform vec2 screenShape;\n\nconst float FOCAL = 1.762;\nconst float SHARPER = -1.0;\nconst float SHOULDER = 4.5;\nconst float SHOULDER_STRAIGHT = 0.2;\n\nvec3 shoulder(vec3 light) {\n  vec3 curved = pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec3 unshoulder(vec3 colour) {\n  vec3 curved = pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec4 picking(int i) {\n  return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));\n}\n\nvec4 project(vec3 point) {\n  vec3 seen = view * (point - eye);\n  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);\n}\n\nin vec2 at0;\nin vec2 cellAt;\nin vec4 tint;\nin float near;\nuniform int kind;\nuniform float time;\nuniform vec4 factors;\nuniform vec4 layers[3];\nuniform sampler2D map0;\nuniform sampler2D map1;\nuniform sampler2D map2;\n\nuniform float fill;\nuniform float covers;\nout vec4 colour;\n\nvoid shine(vec3 light, float alpha) {\n  colour = covers > 0.0\n    ? vec4(0.0, 0.0, 0.0, max(light.r, max(light.g, light.b)) > 0.004 ? 0.125 : 0.0)\n    : vec4(light, clamp(alpha, 0.0, 1.0)) * fill;\n}\n\n\nvec3 encoded(vec3 linear) {\n  linear = max(linear, vec3(1e-35));\n  return mix(pow(linear, vec3(1.0 / 2.4)) * 1.055 - 0.055, linear * 12.92, lessThan(linear, vec3(0.0031308)));\n}\nvec3 decoded(vec3 stored) {\n  return mix(pow((stored + 0.055) / 1.055, vec3(2.4)), stored / 12.92, lessThanEqual(stored, vec3(0.04045)));\n}\n\n\nvoid main() {\n  if (kind == 0) {\n    vec2 tiles = vec2(textureSize(map0, 0));\n    vec4 texel = texture(map0, vec2(at0.x * tiles.y / tiles.x, at0.y));\n    vec4 lit = vec4(decoded(texel.rgb), texel.a) * tint;\n    shine(max(lit.rgb, 0.0), lit.a);\n    return;\n  }\n  vec4 texel = kind == 1\n    ? texture(map0, fract(layers[0].xy * at0 + layers[0].zw) / factors.w + cellAt)\n    : texture(map0, layers[0].xy * at0 + layers[0].zw + time * layers[2].xy)\n      * texture(map1, layers[1].xy * at0 + layers[1].zw + time * layers[2].zw)\n      * texture(map2, at0);\n  float opacity = texel.a * tint.a;\n  float kept = mix(1.0, opacity, factors.x);\n  shine(texel.rgb * tint.rgb * kept * near, opacity * factors.z * near);\n}"]];
export declare function createScene(gl: WebGL2RenderingContext, { hull, whole }: Files, ghost: Ghost): {
    draw: (eye: Eye, seconds?: number) => void;
    setPose: (idle: IdlePose) => number;
    setSun: (sun: SunPosition | null) => void;
    setDirt(level: number | null): void;
    setSiegeEntry: (entry: StanceEntry | null) => number | null;
    setSiege(on: boolean, animate: boolean, seconds: number): void;
    setStances: (entry: StanceEntry | null) => number | null;
    setWarps: (entry: StanceEntry | null) => number | null;
    setStance: (kind: StanceKind, animate: boolean, seconds: number) => void;
    setWarp: (kind: WarpKind, animate: boolean, seconds: number) => void;
    shifting(seconds: number): boolean;
    setSkin(skin: Skin, turns: boolean, keep?: boolean): number;
    setLayers(skin: Skin): void;
    setTransition(style: SkinTransition): void;
    setSweep(value: number, layers?: number): void;
    setTurrets(placed: PlacedTurrets[]): void;
    arm(turret: LoadedTurret, arms: Arms): void;
    setGuns(slots: ReadonlySet<number>, speeds?: MissileSpeeds): void;
    setModules(modules: readonly ActiveModule[], animate: boolean): void;
    setThrottle(on: boolean, animate: boolean, seconds: number): void;
    setEmblems(logos: Logos): void;
    setOpaques(placed: PlacedTurrets[]): void;
    setAlive(alive: boolean): void;
    setFill(value: number): void;
    readonly skinned: boolean;
    setLite(on: boolean): void;
    readonly foggy: boolean;
    dropFog(): void;
};
