# Scope decisions — Strategic cruisers take their turret mounts from the fitted subsystems

_Recorded 2026-12-15. Part of neocom-desk #7482, #7492. Follows `20261214-090000-the-ring-ship-draws-the-fits-turrets.md`._

- **The hull has no mounts of its own.** `csc1_t3`, `gsc1_t3`, `msc1_t3` and `asc1_t3` author two
  `locatorTurrets` (group 1) with an all-zero 3x3 (Tengu, Loki, Proteus; Proteus also at the origin) or two
  stray ones (Legion). The real hardpoints are in the four subsystem hulls the SOF DNA adds: `<hull>_s1vN`
  (Core), `_s2vN` (Defensive), `_s3vN` (Offensive), `_s4vN` (Propulsion), N = 1..3. Each carries its own
  `locatorTurrets` (Tengu: Core has groups 3, 4, 6; Offensive 1, 2, 5, 7; Propulsion 8; Defensive none).
- **CCP's rule:** CEJS `EveSOF.js` `SetupLocators` (4322) walks every hull of the DNA, appends each one's
  `GetHullTurretLocators` to the ship's locator list with a running `hullOffset`, then
  `addOffset(hullOffset, GetHullNextSubsystemOffset(i))` (the first `next_subsystem` locator of the hull's
  locator sets, 737) before the next hull.
- **Order is the subsystem slot**: `s1`..`s4` (SDE group order Core, Defensive, Offensive, Propulsion). A
  subsystem's turrets sit at its locator plus the sum of the `next_subsystem` offsets of the ones before it.
  Checked against the drawn hull: with offsets, the 27 Core/Defensive/Offensive combinations of each hull put
  the Offensive mounts within a few metres of the hull's own surface for the combination the hull's mesh
  carries; without them 40 to 65 m.
- **New data, additive**: `skins.json` gains `subsystems: { types: { <typeId>: <subsystem hull> }, hulls: {
  <subsystem hull>: <file> } }` and `turrets/<subsystem hull>.<hash>.json` files, `{ next, mounts }` (`mounts` in
  the `turrets` row format, hull-local). Existing keys and files are unchanged; an older client ignores the new
  key and still draws the hull's own (empty) mounts.
- **New input**: `subsystems` on `show()` and `setSubsystems()`: the fitted subsystem type IDs. A hull whose
  build lists subsystems for it (`<hull>_sNvM`) never uses its own mounts; the viewer places the slots on
  the given subsystems only.
- **Left out:** the subsystems' meshes. The hull file is still the one mesh drawn, so a variant other than the one
  baked into it can leave a mount off the surface. Mounts that ride a moving part (bone 0 only). A subsystem
  that is not given leaves its mounts out and its offset out of the sum. Subsystem lights, decals and effects.
- **Logo banners belong to the mesh that is drawn, not to the fit.** The four hulls carry no banner; their subsystem hulls
  do: the corporation's on Core and Propulsion, the alliance's on both sides of Offensive, none on Defensive. The mesh
  the client files hold for the ship itself is one combination, which its own areas' texture paths name (Tengu
  2-2-1-3, Legion 3-1-2-2, Proteus 1-2-1-2, Loki 2-3-1-2, as Core-Defensive-Offensive-Propulsion variants). Moved by
  the running `next_subsystem` offset those subsystems' meshes lie exactly on it, so the build adds that combination's
  banners to the hull. Another variant's banner would hang beside a hull that is not drawn.
