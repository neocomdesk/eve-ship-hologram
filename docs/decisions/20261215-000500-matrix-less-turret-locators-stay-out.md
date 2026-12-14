# Scope decisions — Matrix-less turret locators stay out

_Recorded 2026-12-15. Part of neocom-desk #7482, item 4. Follows `20261214-230000-turret-mounts-take-the-joint-of-their-name.md`._

- **No change.** The Maller's hull (`ac2_t1`) authors `locator_turret_7a` and `7b` with no matrix and has no joint
  of that name. CEJS lists them because `EveLocator2.transform` defaults to the identity (`mat4.create()`), so a
  turret there would sit at the hull's origin.
- **Nothing a fit can reach uses them.** A slot takes group `slot + 1` (`mountRows`); the Maller (624, the only
  type on `ac2_t1`) has 5 high slots, and groups 1–6 and 8 are already placed by their joints.
- **Taking a missing matrix as the identity would hurt elsewhere.** The Venture (`oref1_t1`, 3 high slots, 2
  turret hardpoints) has eight locators, all with no matrix and no joint: its mining lasers would draw inside the
  hull's middle. `ac2_ix` (Vangel) is like `ac2_t1`.
- **Left out:** the identity default, until a hull is found whose reachable group has only a matrix-less locator
  and the game is seen to draw it at the origin.
