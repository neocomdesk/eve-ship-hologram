import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { trailShaders } from './missileShaders.ts';
import * as shaders from './shaders.ts';

const sources = readdirSync(new URL('.', import.meta.url)).flatMap(
  (file) => /^(.*)haders\.ts$/.exec(file)?.[1] ?? []
);
const modules = await Promise.all(
  sources.map(async (file) => [file, (await import(`./${file}haders.ts`)) as Record<string, unknown>] as const)
);
const written = modules.flatMap(([file, made]) =>
  Object.entries(made).flatMap(([name, value]) =>
    [value, ...(typeof value === 'object' && value !== null ? Object.values(value) : [])].flatMap(
      (pair) =>
        Array.isArray(pair) && pair.length === 2 && pair.every((source) => typeof source === 'string')
          ? [[`${file} ${name}`, pair[1] as string] as const]
          : []
    )
  )
);
const stages = Object.entries(shaders).flatMap(([name, value]) =>
  Array.isArray(value) && value.every((source) => typeof source === 'string')
    ? (value as string[]).map((source, i) => [`${name}[${i}]`, source] as const)
    : []
);

describe('shader sources', () => {
  it('finds the stages', () => {
    expect(stages.length).toBeGreaterThan(10);
  });

  it.each(written.filter(([, source]) => /\b(?:u?int|[iu]vec\d)\b/.test(source)))(
    '%s counts in 32 bits where a phone would take 16',
    (_, source) => {
      expect(source).toMatch(/^precision highp int;$/m);
    }
  );

  it.each(stages)('%s declares each global name once', (_, source) => {
    const names = [
      ...source.matchAll(
        /^(?:uniform|in|out|const)\s+(?:highp\s+|mediump\s+|lowp\s+)?\w+\s+(\w+)/gm
      ),
    ].map((match) => match[1]);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it.each(stages)('%s takes the normal map tilt as baked, with no gain', (_, source) => {
    expect(source).not.toMatch(/texture\(normalMap, at\)\.xy \* 2\.0 - 1\.0\)?\s*\*/);
  });

  it.each(stages)('%s picks no vector component by a variable index', (_, source) => {
    expect(source.match(/\w+\[[^\]]+\]\[(?!\d+\])[^\]]+\]/g) ?? []).toEqual([]);
  });
});

describe('shoulder', () => {
  it('leaves dark values as they are, which 1 - x in 32 bits would round to black or to steps', () => {
    const fragment = shaders.nebulaShaders[1];
    expect(fragment).toContain('mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)))');
    expect(fragment).toContain('mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)))');
  });
});

describe('the light buffer', () => {
  it.each([
    ['skinShaders', 'encoded(light)'],
    ['glowShaders', 'encoded(hue'],
    ['glassShaders', 'encoded(shaded)'],
    ['fogShaders', 'encoded(light)'],
  ] as const)('%s stores display values, as the game does', (name, written) => {
    expect(shaders[name][1]).toContain(written);
  });

  it.each(['planeShaders', 'flareShaders', 'spotlightGlowShaders', 'lightShaders'] as const)(
    '%s adds its light as it is',
    (name) => {
      expect(shaders[name][1]).not.toContain('encoded(');
    }
  );

  it('takes missile trails read as light and stored as display values', () => {
    expect(trailShaders[1]).toContain('vec4(decoded(texel.rgb), texel.a) * tint');
    expect(trailShaders[1]).toContain('encoded(lit.rgb)');
  });

  it('is read back to light before the film curve', () => {
    expect(shaders.toneShaders[1]).toContain('film(decoded(here.rgb))');
  });

  it('is encoded to sRGB after the film curve', () => {
    expect(shaders.toneShaders[1]).toContain('encoded(film(decoded(here.rgb)))');
  });
});

describe('skinShaders', () => {
  it('scales the gloss by the roughness map, but not the reflectivity', () => {
    expect(shaders.skinShaders[1]).toContain('mix(gloss * finish.r, PAINT_GLOSS, painted)');
    expect(shaders.skinShaders[1]).toContain('mix(fresnel, PAINT_FRESNEL, painted)');
  });

  it('grows the dirt by one less the level, as the game does', () => {
    expect(shaders.skinShaders[1]).toContain('clamp(finish.b * noise.w / (1.0 - dirtLevel), 0.0, 1.0)');
  });

  it.each(['skinShaders', 'glassShaders'] as const)(
    '%s fits the mirrored sky by 1 - roughness², as the game does',
    (name) => {
      expect(shaders[name][1]).toContain('vec4 fit = (1.0 - roughness * roughness) * vec4(1.0417,');
      expect(shaders[name][1]).not.toContain('mirrored(fresnel, roughness * roughness');
    }
  );
});

describe('maskShaders', () => {
  it("weights its light by the texture's own alpha, not by the tint's alpha", () => {
    expect(shaders.maskShaders[1]).toContain('shine(texel.rgb * tint.rgb * texel.a,');
  });
});

describe('halos', () => {
  it('dims a spotlight by the depth around its middle, at 16 points within 6 pixels', () => {
    expect(shaders.LAMP_TAPS).toHaveLength(16);
    expect(Math.max(...shaders.LAMP_TAPS.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(6);
    expect(shaders.spotlightGlowShaders[0]).toContain('return open * open;');
  });

  it('fades a flare quad as a sphere against the scene', () => {
    expect(shaders.flareShaders[1]).toContain('length(2.0 * vec3(at - 0.5, deep))');
  });
});
