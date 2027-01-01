import { common, PLANE_COVER, storedLight, type Shaders } from './shaders.ts';
import { WEAPON_CONSTANTS, weaponMaps, type WeaponKind } from './weaponKinds.ts';

const constants = (kind: WeaponKind) => {
  const names = WEAPON_CONSTANTS[kind];
  return `uniform vec4 constants[${names.length}];
${names.map((name, i) => `#define ${name} constants[${i}]`).join('\n')}`;
};

const shared = (kind: WeaponKind) => `${common}
uniform float size;
uniform vec3 from;
uniform vec3 to;
uniform float time;
uniform float roll;
const float SOFT = 30.0;
uniform sampler2D ${weaponMaps(kind).join(', ')};
${constants(kind)}
${storedLight}
float unlit(float stored) {
  return decoded(vec3(stored)).x;
}

`;

const passed = (word: string) => `
${word} vec2 at;
${word} vec4 more;
${word} float ratio;
${word} float envelope;
flat ${word} int quad;
`;

const vertexTools = `
uniform float shortSide;

const float REACH = 16.0;

vec3 seenBy(vec3 metres) {
  return view * (metres - eye * size);
}

vec4 clipped(vec3 seen) {
  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1 * size, seen.z);
}

vec2 corner() {
  return vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) - 0.5;
}

vec3 fired() {
  return normalize(to - from);
}

float facingEye(vec3 way) {
  return dot(way, -vec3(view[0][2], view[1][2], view[2][2]));
}

float leastWidth(vec4 place) {
  return 4.0 / FOCAL * place.w / (shortSide * lens);
}

vec4 ribbon(vec3 a, vec3 b, vec2 corner, float width, bool held) {
  vec4 start = clipped(seenBy(a));
  vec4 end = clipped(seenBy(b));
  vec2 along = (end.xy / end.w - start.xy / start.w) / screenShape;
  float reach = length(along);
  along = reach > 0.0 ? along / reach : vec2(1.0, 0.0);
  vec4 place = mix(start, end, corner.x + 0.5);
  float wide = held ? max(leastWidth(place), width) : width;
  place.xy += vec2(along.y, -along.x) * wide * corner.y * screenShape;
  return place;
}

vec4 card(vec3 centre, float scale, vec2 corner, out float depth) {
  vec3 seen = seenBy(centre);
  depth = seen.z;
  seen.xy += corner * REACH * scale;
  vec4 place = clipped(seen);
  place.z = (1.0 - 0.1 * size / max(seen.z - REACH * scale, 0.06 * size)) * place.w;
  return place;
}
`;

const fragmentTools = `
uniform sampler2D depth;
uniform vec2 pixel;
uniform float fill;
out vec4 colour;

const float COVER = ${PLANE_COVER};
const float FULLY_COVERED = 32.0;

float falloff(float across) {
  return texture(FalloffMap, vec2(across, 0.0)).x;
}

float clearOf(float soft) {
  float here = texture(depth, gl_FragCoord.xy * pixel).x * 2.0 - 1.0;
  float behind = 0.1 * size / max(1.0 - here, 1e-7);
  return clamp((behind - more.y + soft) / soft, 0.0, 1.0);
}

float flare(float scale) {
  float soft = sqrt(scale) * SOFT;
  float apart = length(at);
  float clear = clearOf(soft);
  float along = (1.0 - max(1.0 - apart, 0.0) * clear) * 0.5 + 0.5;
  float slope = apart * 0.5 + 0.5;
  return textureGrad(FalloffMap, vec2(along, 0.0), vec2(dFdx(slope), 0.0), vec2(dFdy(slope), 0.0)).x;
}

float flicker() {
  return 1.0 - textureLod(NoiseMap, vec2(time * Flicker.y, 0.0), 0.0).x * Flicker.x;
}

float ends(float along, float reach) {
  return clamp(min(along, 1.0 - along) * reach, 0.0, 1.0);
}

void shine(vec3 light) {
  vec3 stored = encoded(max(light * flicker(), vec3(0.0))) * fill;
  colour = vec4(stored, COVER * min(max(stored.r, max(stored.g, stored.b)) * FULLY_COVERED, 1.0));
}
`;

const muzzleVertex = `
vec4 muzzle(vec2 corner, float level) {
  float wobble = textureLod(NoiseMap, vec2(time, 0.0), 0.0).x;
  float reach = FireParams.x * (1.0 + FireParams.w * (wobble - 1.0));
  vec3 way = fired();
  envelope = level * FireParams.z * (1.0 - abs(facingEye(way)));
  at = corner + 0.5;
  return ribbon(from, from + way * reach, corner, Intensity.x * FireParams.y * REACH, false);
}
`;

const muzzleFragment = `
vec3 muzzleLight() {
  float wild = 0.3 + 0.7 * texture(NoiseMap, vec2(2.0 * at.x - time * 60.0, 2.0 * at.y)).y;
  float cloud = unlit(texture(CloudMap, clamp(at, 0.0, 1.0)).z);
  return Intensity.x * Color.rgb * ((1.0 + roll * FireParams.w) * wild * cloud * envelope);
}
`;

const sourceFlare = `
vec4 sourceFlare(vec2 corner, float level) {
  float scale = mix(FlareIntensity.y, FlareIntensity.x, facingEye(fired()) * 0.5 + 0.5) * Intensity.x * level;
  float depth;
  at = corner * 2.0;
  vec4 place = card(from, scale, corner, depth);
  more = vec4(scale, depth, 0.0, 0.0);
  return place;
}
`;

const beamVertex = `
vec4 beam(vec2 corner) {
  float wide = Intensity.x * REACH;
  vec4 place = ribbon(from, to, corner, wide, true);
  ratio = leastWidth(place) / wide;
  at = corner + 0.5;
  return place;
}

float widthOf(vec4 place) {
  return max(leastWidth(place), Intensity.x * REACH);
}

float endReach() {
  return distance(from, to) / (sqrt(Intensity.x) * SOFT) * 0.5;
}
`;

const nothing = `gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;

const laser: Shaders = [
  `${shared('laser')}${passed('out')}${vertexTools}${sourceFlare}${beamVertex}
void main() {
  quad = gl_InstanceID;
  vec2 corner = corner();
  more = vec4(0.0);
  envelope = 1.0;
  ratio = 1.0;
  if (Intensity.x <= 0.0) {
    ${nothing}
  } else if (quad == 0) {
    gl_Position = beam(corner);
    float detail = SplashIntensity.w;
    float along = at.x * distance(from, to) / Clouds.y;
    float scroll = -(roll + time) * Clouds.z;
    more = vec4(
      endReach(),
      (along + scroll) * detail,
      corner.y * widthOf(gl_Position) / Clouds.y,
      (along + scroll * Clouds.w) * detail
    );
  } else gl_Position = sourceFlare(corner, 1.0);
}`,
  `${shared('laser')}${passed('in')}${fragmentTools}
void main() {
  if (quad == 0) {
    float cloud = texture(CloudMap, more.yz).x * texture(CloudMap, more.wz).x * texture(CloudMap, vec2(at.x, roll)).z;
    float level = falloff(at.y) * min(1.0 / ratio, 1.0) * ends(at.x, more.x);
    shine(level * mix(cloud, 1.0, clamp(1.0 - Clouds.x, 0.0, 1.0)) * Color.rgb * Intensity.x);
  } else shine(flare(more.x) * more.x * Color.rgb);
}`,
];

const projectile: Shaders = [
  `${shared('projectile')}${passed('out')}${vertexTools}${sourceFlare}${beamVertex}${muzzleVertex}
void main() {
  quad = gl_InstanceID;
  vec2 corner = corner();
  more = vec4(0.0);
  envelope = 1.0;
  ratio = 1.0;
  if (Intensity.x <= 0.0) {
    ${nothing}
  } else if (quad == 0) {
    gl_Position = beam(corner);
    more = vec4(
      endReach(),
      (at.x * distance(from, to) - (time + Shots.w) * Shots.z) / Shots.y,
      0.0,
      0.0
    );
  } else if (quad == 1) gl_Position = sourceFlare(corner, 1.0);
  else gl_Position = muzzle(corner, 1.0);
}`,
  `${shared('projectile')}${passed('in')}${fragmentTools}${muzzleFragment}
void main() {
  if (quad == 0) {
    float shot = floor(more.y);
    float tracer = unlit(textureGrad(CloudMap, vec2(more.y, shot / 32.0), vec2(dFdx(more.y), 0.0), vec2(dFdy(more.y), 0.0)).x);
    float level = falloff(at.y) * min(1.0 / ratio, 1.0) * ends(at.x, more.x);
    shine(level * tracer * Color.rgb * Intensity.x);
  } else if (quad == 1) shine(flare(more.x) * more.x * Color.rgb);
  else shine(muzzleLight());
}`,
];

const twinClouds = `
float clouds() {
  float cloud = unlit(texture(CloudMap, more.yz).y) * unlit(texture(CloudMap, more.wz).y);
  return mix(cloud, 1.0, clamp(1.0 - Clouds.x, 0.0, 1.0));
}
`;

const artillery: Shaders = [
  `${shared('artillery')}${passed('out')}${vertexTools}${sourceFlare}${beamVertex}${muzzleVertex}
float flash(float fades) {
  float since = time - Shots.x;
  return since > 0.0
    ? clamp(1.0 - since / Flashes.y * fades, 0.0, 1.0)
    : clamp(1.0 + since / Flashes.x, 0.0, 1.0);
}

void main() {
  quad = gl_InstanceID;
  vec2 corner = corner();
  more = vec4(0.0);
  envelope = 1.0;
  ratio = 1.0;
  float flown = (time - Shots.x) / (Shots.y - Shots.x);
  if (quad == 0) {
    vec3 head = mix(from, to, clamp(flown, 0.0, 1.0));
    float wide = Intensity.x * REACH;
    float trail = clamp(1.0 - max(flown - 1.0, 0.0) * Shots.w, 0.0, 1.0);
    if (flown <= 0.0 || trail <= 0.0) {
      ${nothing}
      return;
    }
    gl_Position = ribbon(from, head, corner, wide, true);
    ratio = leastWidth(gl_Position) / wide;
    at = corner + 0.5;
    float along = at.x * distance(from, head) / Clouds.y;
    float scroll = (roll + time) * Clouds.z;
    more = vec4(
      trail * trail,
      along + scroll,
      corner.y * widthOf(gl_Position) / Clouds.y,
      along - scroll * 0.91
    );
  } else if (quad == 1) gl_Position = muzzle(corner, flash(2.0));
  else if (quad == 2) gl_Position = sourceFlare(corner, flash(1.0));
  else if (flown >= 0.0 && flown < 1.0) {
    float scale = mix(Shots.z, Flashes.w, flown) * Intensity.x;
    float depth;
    at = corner * 2.0;
    gl_Position = card(mix(from, to, flown), scale, corner, depth);
    more = vec4(scale, depth, 0.0, 0.0);
  } else {
    ${nothing}
  }
}`,
  `${shared('artillery')}${passed('in')}${fragmentTools}${twinClouds}${muzzleFragment}
void main() {
  if (quad == 0) {
    float level = unlit(texture(CloudMap, vec2(0.0, at.y)).x) * at.x * at.x * more.x;
    shine(level * clouds() * min(1.0 / ratio, 1.0) * Color.rgb * Intensity.x);
  } else if (quad == 1) shine(muzzleLight());
  else shine(flare(more.x) * more.x * Color.rgb);
}`,
];

const blastPulse = `
float pulseAt(float along) {
  float reach = distance(from, to);
  float trail = min(reach * 2.0, Shots.z);
  float flown = (time - Shots.x) / (Shots.y - Shots.x);
  return (along * reach / (reach + trail) - flown) * reach / trail + 1.0;
}

float tail(float pulse) {
  return pulse < 0.0 ? clamp(pulse * Shots.w + 1.0, 0.0, 1.0) : 1.0;
}
`;

const blast: Shaders = [
  `${shared('blast')}${passed('out')}${vertexTools}${sourceFlare}${beamVertex}${muzzleVertex}${blastPulse}
float ramp() {
  float pulse = pulseAt(0.0);
  return unlit(textureLod(ShotsMap, vec2(clamp(pulse, 0.0, 1.0), 0.0), 0.0).x) * tail(pulse);
}

void main() {
  quad = gl_InstanceID;
  vec2 corner = corner();
  more = vec4(0.0);
  envelope = 1.0;
  ratio = 1.0;
  if (Intensity.x <= 0.0) {
    ${nothing}
  } else if (quad == 0) {
    gl_Position = beam(corner);
    float along = at.x * distance(from, to) / Clouds.y;
    float scroll = (roll + time) * Clouds.z;
    more = vec4(
      pulseAt(at.x),
      along + scroll,
      corner.y * widthOf(gl_Position) / Clouds.y,
      along - scroll * 0.91
    );
  } else if (quad == 1) gl_Position = sourceFlare(corner, ramp());
  else gl_Position = muzzle(corner, ramp());
}`,
  `${shared('blast')}${passed('in')}${fragmentTools}${twinClouds}${blastPulse}${muzzleFragment}
void main() {
  if (quad == 0) {
    if (more.x > 1.0) discard;
    float reach = 0.5 * distance(from, to) / (sqrt(Intensity.x) * SOFT);
    float level = texture(StretchFalloffMap, vec2(at.y, 0.0)).x * min(1.0 / ratio, 1.0) * ends(at.x, reach);
    level *= unlit(texture(ShotsMap, vec2(clamp(more.x, 0.0, 1.0), 0.0)).x) * tail(more.x);
    shine(level * clouds() * Color.rgb * Intensity.x);
  } else if (quad == 1) shine(flare(more.x) * more.x * Color.rgb);
  else shine(muzzleLight());
}`,
];

const atomic: Shaders = [
  `${shared('atomic')}${passed('out')}${vertexTools}
void main() {
  quad = gl_InstanceID;
  vec2 corner = corner();
  more = vec4(0.0);
  envelope = 1.0;
  ratio = 1.0;
  if (Properties.y <= 0.0) {
    ${nothing}
    return;
  }
  float reach = distance(from, to);
  if (quad == 0) {
    float wide = Properties.x * Properties.y * Properties.w * REACH;
    gl_Position = ribbon(from, to, corner, wide, true);
    float least = leastWidth(gl_Position);
    ratio = least / (Properties.y * REACH);
    at = corner + 0.5;
    more = vec4(
      reach / (sqrt(Properties.y) * SOFT) * 0.5,
      (at.x * reach / Clouds.y - (roll + time) * Clouds.z) * SplashIntensity.w,
      corner.y * max(least, wide) / Clouds.y,
      reach * 0.25
    );
    return;
  }
  at = corner * 2.0;
  float depth;
  float scale = Properties.x;
  vec3 centre = from;
  if (quad == 2)
    scale = mix(FlareIntensity.y, FlareIntensity.x, facingEye(fired()) * 0.5 + 0.5);
  if (quad == 3) {
    centre = mix(from, to, 4.0 / reach * Properties.x);
    scale = StretchStartFlare.x * Properties.x;
  }
  gl_Position = card(centre, scale, corner, depth);
  more = vec4(scale, depth, 0.0, 0.0);
}`,
  `${shared('atomic')}${passed('in')}${fragmentTools}
float core() {
  float around = atan(at.y, at.x) * 0.159155 + 0.5;
  float inward = 1.0 - length(at) * 2.0;
  vec2 across = vec2(dFdx(inward));
  vec2 down = vec2(dFdy(inward));
  float clock = roll + time;
  float level;
  if (inward < 0.0) {
    vec2 place = vec2(around, inward) * CoreFireAnimation.xy + clock * CoreFireAnimation.zw;
    float burning = textureGrad(CloudMap, place, across, down).x + inward / CoreFireLook.x;
    level = pow(max(burning, 0.0), CoreFireLook.y) * CoreFireLook.z;
  } else {
    vec2 place = vec2(around - inward * CoreVortexLook.x, -inward) * CoreVortexAnimation.xy + clock * CoreVortexAnimation.zw;
    float swirling = textureGrad(CloudMap, place, across, down).y - inward / CoreVortexLook.y;
    level = pow(max(swirling, 0.0), CoreVortexLook.z) * CoreVortexLook.w;
  }
  float rim = max(Border.x - abs(inward) / Border.x, 0.0);
  return (level + pow(rim, Border.z) * Border.y) * Properties.y;
}

float glow() {
  float soft = sqrt(more.x / StretchStartFlare.x / Properties.x) * SOFT;
  float clear = clearOf(soft);
  float near = max(1.0 - length(at), 0.0) * clear;
  return pow(near, StretchStartFlare.z) * StretchStartFlare.y * Properties.y * Properties.y;
}

void main() {
  if (quad == 0) {
    float middle = 1.0 - abs(1.0 - 2.0 * at.y);
    float level = falloff(at.y) * min(1.0 / ratio, 1.0) * middle * middle * ends(at.x, more.x);
    level *= mix(texture(CloudMap, more.yz).w, 1.0, clamp(1.0 - Clouds.x, 0.0, 1.0));
    level *= min((at.x * more.w / Properties.x - 1.0) / StretchStartFlare.w, 1.0);
    shine(max(level, 0.0) * Color.rgb * Properties.y);
  } else if (quad == 1) shine(core() * Color.rgb);
  else if (quad == 2) shine(flare(more.x) * more.x * Color.rgb * Properties.y);
  else shine(glow() * Color.rgb);
}`,
];

export const STRETCH_SHADERS: Record<WeaponKind, Shaders> = {
  laser,
  projectile,
  artillery,
  blast,
  atomic,
};

export function drawnQuads(kind: WeaponKind, quads: number): number {
  if (kind === 'atomic') return 4;
  if (kind === 'laser') return Math.min(quads, 2);
  return Math.min(quads, kind === 'artillery' ? 4 : 3);
}
