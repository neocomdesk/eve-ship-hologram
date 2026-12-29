# Scope decisions — Transparent effect areas are blended

_Recorded 2026-12-29. Replaces "meshes in any list but `additiveAreas`" in
`20261211-104650-the-ring-ship-draws-the-soct-hulls-energy.md` for `transparentAreas`._

- **A child mesh's `transparentAreas` under `ubershader.fx` and `texturecolor.fx` are drawn.** The pixel shader is the
  one the additive areas use (read from the compiled `.sm_hi` on CCP's CDN). It also writes
  `saturate(map1.a × map2.a × mask.a × DiffuseColor.a)` as alpha, which the edge factor does not scale
  (`texturecolor`: `texture.a × DiffuseColor.a × Brightness`, both faces).
- **The blend is the engine's, not the shader's.** The compiled passes set only the cull mode. Trinity draws
  transparent batches with `RM_ALPHA` (`SRCALPHA`, `INVSRCALPHA`, no depth write) before the additive ones
  (`EveSpaceScene.cpp`, `Tr2EffectStateManager.cpp`). So a black layer darkens what is behind it, and a layer with
  an edge factor of 0 is kept.
- **Order.** Paint, solid effect meshes, transparent layers, then glow decals, planes and added effects. A
  transparent layer does not change the light buffer's coverage, so over empty space it darkens nothing, as with
  flames.
- **Not sorted by distance.** The game sorts transparent objects back to front each frame. The ring draws them in
  the file's order, which differs only where two of them overlap in different colours.
- **New data only.** The layers go under `alphaLayers` and their textures are new files ending `-alpha`, so a
  released viewer draws what it drew. A transparent layer on a moving part stays in its effect set with its `part`,
  since a rider file's layers are only added.
- **A mesh only transparent layers use does not count against the vertex caps,** so no added layer moves out of its
  set or is dropped from a moving part to make room.
- **87 hulls draw them** (189 layers over their factions, 116 textures, 6 MB). Rendered before and after, the change
  is small: tinted strips, vents and windows. There is no game frame to compare with.
- **Left out, with a build line each:** `quadglassv5.fx` (lit glass), `ubershader4layer.fx`,
  `motionvectorramp.fx` on a mesh, `childhazespherical.fx`, `fxv5.fx`, `ubershadercube.fx`, and the `ubershader`
  option the additive areas leave out too (`VARIATION=PHONG`). A transparent area with `UBER_DEPTH_ON` fades its
  alpha as well as its colour.
