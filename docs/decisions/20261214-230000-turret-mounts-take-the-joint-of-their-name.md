# Scope decisions — Turret mounts take the joint of their name

_Recorded 2026-12-14._

- **A turret locator with a skeleton bone of the same name is placed by that bone**, as the game does: CEJS
  `EveSpaceObject2.js` `DetermineLocatorType` (4487) returns `ELT_JOINT` when `FindLocatorJointByName` finds the
  bone, and `EveMobile.js` (320) then takes the bone's world transform (`GetBoneWorldTransform`, 4547) in place of
  the authored `locatorTurrets` transform.
- The bone's bind world is the inverse of its `InverseWorldTransform` in the hull's `.gr2`; the mount's existing
  part (`locatorPart`, the bone or its nearest numbered ancestor) still turns it with the pose each frame.
- **A `locator_*` bone with no authored locator is a mount too**, as CEJS finds it by the same name lookup
  (e.g. `ac2_t1` gains 12, `ac2_t2a` has 16 joints and no authored locators).
- Why: on the Perseverance (`orede1_t2c`, 91174) the authored locators `1a`–`4b` sit up to 650 m out at scale
  9.77, so a fitted harvester drew huge near the top centre. Its joints put them on the forward arm at scale 1,
  matching a CEJS render with four Ice Harvesters. Of 115 skinned hulls with joint locators, about 93 move
  (many by 0.4–3 hull radii) or change scale (e.g. `angt1_t1` 52.29 → 1, `cdn1` 44.77 → 1). Executioner and Rifter
  were checked against CEJS too.
- **The data is unchanged in shape**: the `turrets` rows keep their format, only their matrices (and, for
  joint-only locators, extra rows) differ. An older client draws the same rows and gets the corrected places.
- **Left out:** joints that only appear once an animation is playing (the bind pose is used with the part's
  per-frame turn), and locators on non-skinned hulls (they keep the authored transform).
