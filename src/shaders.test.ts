import { describe, expect, it } from 'vitest';
import * as shaders from './shaders.ts';

const stages = Object.entries(shaders).flatMap(([name, value]) =>
  Array.isArray(value) && value.every((source) => typeof source === 'string')
    ? (value as string[]).map((source, i) => [`${name}[${i}]`, source] as const)
    : []
);

describe('shader sources', () => {
  it('finds the stages', () => {
    expect(stages.length).toBeGreaterThan(10);
  });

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

describe('maskShaders', () => {
  it("weights its light by the texture's own alpha, not by the tint's alpha", () => {
    expect(shaders.maskShaders[1]).toContain('shine(texel.rgb * tint.rgb * texel.a,');
  });
});
