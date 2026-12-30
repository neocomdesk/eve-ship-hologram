# Scope decisions — The ship's fog is drawn from its motion vector emitters (issue #7461)

_Recorded 2026-12-13 · issue #7461._

- **The `fog` key holds fog that emits at rest, from a `Tr2DynamicEmitter`, drawn by `motionvector.fx` in a
  transparent area.** That was 43 of the 51 worn fog systems that emit at rest (`20261213-213908-…`), on about 30
  hulls. Flames, warp fog and GPU emitters are drawn under keys of their own (`20261214-200000-flames-…`,
  `20261214-170000-fog-follows-warp.md`, `20261229-130000-particle-emitters-…`).
- **`fog.<hull>.<faction>` is a new key in `skins.json`, shaped `{ draws: [{ maps, atlas, brightness, emitters }] }`.**
  `maps` is the flipbook (`TextureMap`) and the colour ramp (`ColorRampMap`), written as RGBA to `effects/` under
  a `fog-` prefix, so no new folder needs hosting or caching rules. A viewer before 0.1.12 does not read the key
  and draws the ship as before. Nothing in an older key changes, so the data stays under the same prefix (`hologram-skins/v4/`, which only
  Neocom Desk's `develop` reads; `main` reads `v3/`).
- **An emitter is 32 numbers, in the hull's unit** (`pipeline/lib/hologramFog.mjs`, `src/fog.ts`): origin, the
  3x3 frame of its sphere generator in the hull, radius, phi and theta ranges, speed range, rate, life range,
  birth and death size ranges (`sizeDynamic` x and y), rotation and spin ranges, and its slot count
  (`ceil(rate x longest life)`, after the shared pool of `20261229-260000-halos-fade-by-the-depth-map.md`). A hull carries at most 256 particles.
- **The viewer keeps no particle state.** One instanced quad a slot; the vertex shader works out the slot's age
  from the time, its spawn cycle, and a hash of (emitter, slot, cycle) for its random draws. Fog moves along its
  spawn direction at its speed, slowed by its drag; turbulence and attractors are not applied.
- **Look, from guesses that the game was not checked against:** the flipbook plays once over the particle's life,
  frames cross-faded; colour = ramp(age) x flipbook RGB x `Colors.z` (read as brightness); `size` is the quad's
  half width; the fog adds light like the effect layer, so it can lighten and never darken. The flow map
  (`GradientMap`) and `SpriteFactors`, `ParticleParams`, `VelocityStretch` are not used.
- **Fog is skipped where it costs too much.** `particles: false` skips it and its textures. While the idle
  animation runs, the viewer drops the particle emitters, and on a later slow spell the fog and flames, for the rest
  of that view when 90 frames average over 40 ms, counting only frames after the fade-in with the camera still, so
  loading and gliding do not count.
- **Not verified.** Renders were on an Apple M3 Pro (ANGLE Metal) in headless Chromium, four hulls built with
  `--only` (`gc1_t1`, `cc4_t1`, `mc1_t1`, `aca2_t2`). The fog reads as a faint glow at the vents; no picture of
  the game was set beside it, and no phone frame rate was measured. No full build was run or uploaded.
