import { describe, expect, it } from 'vitest';
import { layerDip, layerLook, layersDue, nextSkinStep } from './skinSwitch.ts';

describe('nextSkinStep', () => {
  it('reveals the first skin from the hologram', () => {
    expect(nextSkinStep(false, true, null)).toEqual({ kind: 'reveal', keep: false, from: 0 });
  });

  it('sweeps from the paint on screen to the next one, keeping the old underneath', () => {
    expect(nextSkinStep(true, true, null)).toEqual({ kind: 'sweep', keep: true, from: 0 });
  });

  it('swaps at once without motion, from the hologram or a skin', () => {
    expect(nextSkinStep(false, false, null)).toEqual({ kind: 'instant', keep: false, from: 1 });
    expect(nextSkinStep(true, false, { kind: 'sweep', progress: 0.3 })).toEqual({
      kind: 'instant',
      keep: false,
      from: 1,
    });
  });

  it('replaces the incoming skin of an early sweep and carries on from where the front is', () => {
    expect(nextSkinStep(true, true, { kind: 'sweep', progress: 0.3 })).toEqual({
      kind: 'sweep',
      keep: false,
      from: 0.3,
    });
  });

  it('keeps a sweep past halfway as the paint underneath and starts again', () => {
    expect(nextSkinStep(true, true, { kind: 'sweep', progress: 0.7 })).toEqual({
      kind: 'sweep',
      keep: true,
      from: 0,
    });
  });

  it('carries a reveal on with the newer skin', () => {
    expect(nextSkinStep(true, true, { kind: 'reveal', progress: 0.4 })).toEqual({
      kind: 'reveal',
      keep: false,
      from: 0.4,
    });
  });
});

describe('layers in a sweep', () => {
  it('swap at halfway, dimmed to nothing there only when they change', () => {
    expect(layersDue(0.49)).toBe(false);
    expect(layersDue(0.5)).toBe(true);
    expect(layerDip(0, true)).toBe(1);
    expect(layerDip(0.5, true)).toBe(0);
    expect(layerDip(1, true)).toBe(1);
    expect(layerDip(0.5, false)).toBe(1);
  });

  it('tell two skins apart by their lights and glows, not by their paint', () => {
    const skin = {
      lights: [[0, 0, 0, 1, 0, 0, 0]],
      lightTones: null,
      cones: [],
      colors: { lightColors: [[1, 0, 0]] },
      spotlights: [],
      planes: [],
      planeTints: [],
      glows: [],
      glowTints: [],
      effects: [],
      smartLights: null,
    };
    expect(layerLook(skin)).toBe(layerLook({ ...skin, colors: { ...skin.colors } }));
    expect(layerLook(skin)).not.toBe(layerLook({ ...skin, colors: { lightColors: [[0, 1, 0]] } }));
  });
});
