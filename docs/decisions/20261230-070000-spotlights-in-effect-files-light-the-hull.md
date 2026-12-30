# Scope decisions — Spotlights in effect files light the hull

_Recorded 2026-12-30. Counts are over 513 hulls and 3,518 hull and look pairs._

- **What the client does.** `Tr2SpotLight` goes the same way as a point light: colour times brightness, noise, radius
  scaled by its node. It shines along +Z of its rotation; the outer and inner angles are half angles in degrees, and
  the cone is `LinStep(cos outer, cos inner, cos)²`. A light profile multiplies the cone, it does not replace it.
  `Tr2FactionLight` is either kind, coloured by the faction. A light whose file names no colour is black, and one
  without the `AFFECTS_SURFACES` flag does not light a hull (carbonengine/trinity).
- **Drawn now.** 273 hulls had spotlights left out; 258 have one bright enough to draw at rest (3,643 lights, the rest
  are under level 1). They join `spotLights`; their profiles go in `spotCones`, which an older viewer ignores.
- **Lights the ship's state or a mixer steers are drawn as the rest state leaves them.** They were left out on 272 and
  300 hulls. A few lights drawn before were wrong: the Blood Raider Halloween looks' glow follows the ship's speed, so
  at rest it is dark (it was drawn at its stored brightness).
- **Curves repeat.** `scalarAt` held a curve at its end keys; it now cycles or mirrors where the file says so. That
  also moves the Naglfar's furnace smoke from 27 to 2.7 particles a second: the curve cycles, and the old value was a
  held key.
- **Turning beacons stay undrawn.** Every turning spotlight that is bright enough is off at rest: the ewar response
  looks turn theirs at speed, and 35 hull and SKIN group pairs (Upwell and Gold Rush mining ships, ewar response) in
  warp. The viewer does not draw effect lights at speed or in warp, so nothing turns.
- **Smart light sets driven by a curve** (41 hulls) are drawn at rest, their lamps keep their light profile, noise is
  held at its mean, and a haze light's saturation is applied.
- **The 64 light cap, for released viewers.** 108 hulls now want more than 64 lights; 33 were at the cap before. On 74 of them, in at least
  one look, the new lights push out some that were drawn. By the light that reaches the hull's vertices, what comes in
  is brighter than what goes out in all but 19 of 424 looks over the cap. Those 19 are 12 looks of the Upwell ship
  `uwi01` (loses up to 35% of its light in one look, 8% in its own), three Naglfar looks (up to 10%), two Nidhoggur
  looks (up to 24%) and two that lose 2% or less. The Mercenary Den loses the most in its own look: half of its old
  light, for a little more new. A viewer that reads `moreLights` keeps them all:
  `20261230-060000-every-light-is-drawn-from-a-list-per-cell.md`.
- **Not done.** The spotlights cast no shadow (390 of them ask for one). Pulsing lights are held at the mean of their
  loop.
