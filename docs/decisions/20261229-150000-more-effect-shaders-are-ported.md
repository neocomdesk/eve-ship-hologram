# Scope decisions — More effect shaders are ported

_Recorded 2026-12-29. All read from the compiled `.sm_hi` files on CCP's CDN._

- **Drawn:** `fxv5.fx`, `ubershader4layer.fx`, `ubershaderquad.fx`, `flarequadsoft.fx`, `quadglassv5.fx` in
  transparent areas, and the `VARIATION=PHONG` option where `DiffuseColor` is black (every file that has it), so
  the light it would take from the sun is nothing.
- **New data only.** Added layers go under `moreLayers` and soft flares under `gleams`, both of which a released
  viewer ignores. A mesh that only these use is cut down to the triangles they draw.
- **The glass is lit as the viewer lights a hull, not as the game lights it.** The reflection, the sun's highlight
  and its direction are the hull's own. The materials, maps, alpha (one less the paint mask), the untouched first
  material and the two passes (far side, then near side) are the shader's. The game's shadow, horizon and fog terms
  are not applied.
- **An `ubershader4layer` in a transparent area is one pass,** since its two halves share one alpha. In an additive
  area it is two layers.
- **An `ubershaderquad` is flat on the ship, not turned to the eye,** and is seen from one side. A mirrored one, or
  one with other than an outer fresnel factor, is left out with a build line. The client has neither.
