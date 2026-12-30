# Scope decisions — Halos fade by the depth map, and particles share their pool

_Recorded 2026-12-29._

Read from the disassembled `sm_depth` shaders of build 3857798 and from github.com/carbonengine/trinity.

- **A spotlight's sprite and flare are dimmed as a whole, not cut by the hull.** `spotlightglowpool.fx` has no depth
  test. It reads the depth map at 16 points up to 6 pixels around the lamp's centre and multiplies both quads by
  `(1 - hidden share)²`. A point is hidden by `smoothstep` of `0.5 + 50000 x (lamp depth - scene depth) / far`, so a
  surface at the lamp's own depth hides half. The viewer runs the same test in the vertex shader
  (`spotlightGlowShaders`), without the per-pixel turn of the points, which the game needs only for its temporal
  antialiasing.
- **The ramp is 8 m wide (`LAMP_RAMP_METRES`).** 400000 / 50000: the far plane of the client's preview scenes. One
  of them uses 350000, which makes 7 m. The far plane in space is not known.
- **A flare quad fades as a sphere.** `flarequad.fx` and `flarequadsoft.fx` have no depth test either. How far the
  flare lies behind the surface at a pixel, over the shorter side of its quad, joins the distance from its middle:
  `min(length(2 x (across, up, depth)), 1)`. The cards of `cardGlow` belong to another shader and stay depth tested.
- **Flares keep the game's width.** They were narrowed to 0.12 of the hull, as wide ones hazed small ships. The
  missing depth fade caused that haze. The red glow under the Nidhoggur's stern is two flares of 500 and 1000 m.
- **The emitters of a system share its `maxParticleCount`.** `Tr2ParticleSystem::InsertParticle` refuses a particle
  when the pool is full. When `sum(rate x mean life)` passes the pool, every rate is scaled by the pool over that
  sum. The Nidhoggur's steam wants 462 and gets 64; it showed as a white pair of lamps. A system with a bursting
  emitter is not scaled: its peak rate lasts only a moment.
- **Particles are laid over each other, not added up.** They are drawn in slot order. The game sorts them back to
  front, which needs particle state the viewer does not keep.
- **Effect maps are sampled one mip level sharper,** as plane lights are, for the same reason: the game's bias of -1
  while its temporal antialiasing is on.
