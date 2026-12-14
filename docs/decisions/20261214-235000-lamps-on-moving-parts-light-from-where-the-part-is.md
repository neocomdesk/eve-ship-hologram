# Scope decisions — Lamps on moving parts light from where the part is

_Recorded 2026-12-14. Part of neocom-desk #7482, item 1. Follows `20261214-233000-lights-and-effects-ride-their-moving-part.md`._

- **The viewer now draws the `lamps` of a hull's `riderSets` file.** Each lamp (13 numbers: the spot row of
  `spotLights` plus its part) joins the hull's point lights and spot lamps in the light block, sorted with them by
  brightness, so the 32 a hull may carry still hold.
- **Placed on the CPU when the pose changes, not per pixel.** Each time the hull is posed (`poseSpins`) the lamps
  kept in the block are turned and shifted by their part's bone, in hull units as the effect shaders' `riding()`
  does, and the block's place and aim rows are rewritten with `bufferSubData`. No uniform is added and the pixel
  loop is unchanged. A still or reduced-motion ship (`animate: false`) is posed once, so its lamps are placed once;
  a moving one only while the scene is drawing, so the draw-only-while-moving loop and the slow-frame drop are kept.
- **A lamp lights the still hull only**, as every lamp does (`lampLit`): nothing shadows a light, so a lamp on a
  moving part does not light the part it rides.
- **No new key.** `riderSets` and its `lamps` are from `20261214-233000`; an older client never read them and draws
  as before.
- **Checked** on the Navitas (`gf2_t1`, 6 lamps on parts 1–6), the Naglfar (`mdn1_t1`, 2) and the Wolf
  (`mf4_t2a`, 1): the added light lands on the hull beside its part. The Rifter (`mf4_t1`) has no lamp on a moving
  part: its rider file holds 12 flares and no lamps, and its one left-out lamp is on a part that turns (`spins`),
  which this does not cover.
- **Left out:** lamps on turning (`spins`) parts, and a rider lamp's light profile (as before, the build writes
  rider lamps without one).
