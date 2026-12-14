# Scope decisions — Lamps light a cone along their profile, and halo flares are narrowed

_Recorded 2026-12-14 · neocom-desk issue #7467._

- **A part the rest state switches off is not drawn.** A `display` that a binding settles becomes a number, and
  `0` was taken as shown. One test, `hidden` in `hologramEffects.mjs`, now covers `false` and any number not
  above 0, in the effects, point lights, smart lights and particles. On the Perseverance (`orede1_t2c`) this
  removes the docked-only parts: 22 flares over the decal lamps and two unused textures.
- **`wstring` members are read from the file's second string table.** They were read from the first, so every
  `lightProfilePath` (and any other wide string) named the wrong string.
- **A `Tr2PointLight` carries `rotation` and `lightProfilePath`.** Without them every lamp of a file was unread.
- **A lamp is taken as the rest state leaves it.** A lamp (a point light with a light profile) that the ship's
  controller steers, or that a colour mixer drives, is settled the way the effect draws are: `restEffect` runs
  first, at the controller's defaults, and the lamp keeps what it wrote. If `restEffect` cannot read the file,
  the lights are read as before. Other steered or mixer-driven lights are still left out, so no hull lit
  before changes: on a four-hull build (Perseverance, Hulk, Rifter, Dominix) every key and file other than
  `pointLights`, `pointCones`, `smartLights` and the Perseverance's effects is byte for byte what it was.
- **A lamp aims along its rotation × (0, 0, +1),** as found in the client data for the issue. CCP's
  `DynamicLighting.fxh` is not in the client index, so the axis was not checked against the shader. On the
  Perseverance some lamps then aim near horizontal and outward (the `PointLight_13_Ies_O` rows), so their
  pools are small, where the in-game frame shows cones down the plating. At the ring's gain every pool is
  faint against the bright plating.
- **The profile is read as the game's texture, a row of 16-bit floats, at 32 points evenly in
  `(1 − cos θ) / 2`** from straight ahead to straight behind. The two Perseverance profiles then halve at about
  30° and end by about 70° and 90°. The light is the old point light times the profile; the gain, falloff and
  ceiling are unchanged.
- **Up to 32 lights a hull, and 4 profiles.** At 16 the Perseverance would drop most of its lamps. A lamp of a
  fifth profile is left out with a build line. The lights moved from uniform arrays to one std140 block
  (`PointLights`, 2 KB) so the fragment shader's uniform vectors do not grow on phones; the loop still stops at
  the hull's own count.
- **The data is additive.** `pointCones` sits beside `pointLights`, aligned by index; `pointLights` keeps
  seven numbers a light. A client from before reads the first 16 lights, lamps among them, and lights each all
  round.
- **A halo flare wider than 0.12 of the hull is narrowed to that width, not dropped.** The old rule dropped
  flares wider than 0.75. The Perseverance's 80 m `FacingFlare` was 0.68 of the hull and hazed the ship
  head-on like a dome. Dropping it also removed the small bright lamp its core draws; narrowing keeps the lamp
  and its glow and removes the dome. 0.12 was chosen by eye against the head-on capture, from 0.75 (dome),
  0.5 (lamp lost), 0.25 (a halo the size of the bridge) and 0.12. It applies to every hull with smart lights:
  on the Rifter the two 40 m flares become 8 m. Shawn chooses the final value.
- **Not done.** The beam's `UBER_DEPTH_ON` depth fade is still ignored. The smart light sets' own spot and
  point lights, effect spot lights, spotlight-item lights and banner lights are not cast; each has a follow-up
  issue in neocom-desk.
- **Not verified.** The lamp axis against CCP's shader. A phone's frame time with 32 lights. Any hull but the
  four built; no full build was run, so the fleet counts are unknown. Renders were Chromium on Metal.
