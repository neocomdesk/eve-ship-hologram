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
- **New input**: `subsystems` on `show()` and `setSubsystems()`: the fitted subsystem type IDs.
- **The mounts are those of the hull that is drawn.** A body carries the mounts of its own four subsystems. The
  standard hull, drawn for fewer than four, takes only the mounts it authors, as in the client, where a DNA without
  the four has no other: none on the Tengu, Loki and Proteus (a zero-size mount is no mount), and on the Legion the two of
  group 1, which lie on its surface like its other mounts (4 m from the nearest vertex). The mounts of one to three fitted
  subsystems would float beside it.
- **A build without bodies** draws the standard hull for every fit, so the same rule leaves its high slots nearly empty.
  The viewer no longer reads `subsystems` in `skins.json`; the build keeps it for older viewers.
- **Left out:** mounts that ride a moving part (bone 0 only). The bodies themselves:
  `20261230-120000-a-strategic-cruiser-has-a-body-for-each-set-of-subsystems.md`.
- **The standard body's logo banners belong to its mesh.** The four hulls carry no banner; their subsystem hulls
  do: the corporation's on Core and Propulsion, the alliance's on both sides of Offensive, none on Defensive. The mesh
  the client files hold for the ship itself is one combination, which its own areas' texture paths name (Tengu
  2-2-1-3, Legion 3-1-2-2, Proteus 1-2-1-2, Loki 2-3-1-2, as Core-Defensive-Offensive-Propulsion variants). Moved by
  the running `next_subsystem` offset those subsystems' meshes lie exactly on it, so the build adds that combination's
  banners to the hull. A body built from the fitted subsystems carries those of its own four.
