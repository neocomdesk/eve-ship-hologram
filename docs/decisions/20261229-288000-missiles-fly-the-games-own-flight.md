# Scope decisions — Missiles fly the game's own flight

_Recorded 2026-12-30._

- **The look is the missile's own file.** The effect graphic of `effects.MissileDeployment` is 0. The missile is the graphic
  of the charge's group (`groupgraphics`): 387 rocket, 384 light, 772 heavy assault, 385 heavy, 386 cruise, 89 torpedo, 1019
  and 476 the two capital sizes, and 4808 one for each size of breacher pod. A launcher's charge group comes from its
  attributes 604, 605, 606, 609 and 610, since a torpedo launcher's first one names another group.
- **The flight is the engine's** (`EveMissile`, `EveMissileWarhead`): it is pushed out along the muzzle, turns to the target
  as its share of the way grows, wanders, and ends within the file's burst distance. A flight under 1.6 s takes the client's
  short path (`missile.py`).
- **The body, lights and trail are the game's shaders** (`missile.fx`, `lights.fx` and the GPU particle system's emit, update
  and draw passes), with the file's emitters. A puff's motion is solved from its birth, not stepped, with the turbulence
  taken where it was born.
- **A trail starts a frame behind the body.** `EveMissileWarhead::Update` emits from the transform its `UpdateVisibility` set
  the frame before, so a gap shows between the tail and the flame, as in recordings of the client.
- **The particle atlas is an sRGB picture.** `quads.sm` marks `AtlasMap` with `Tr2sRGB`, so the game reads it as light, and
  so does the trail. Each puff is then encoded and added to the buffer (source one, destination one minus alpha), and
  its half width is a quarter of the size in the file. A rocket's flame is therefore wide beside a frigate: 7 m across
  where it is brightest, at half a puff per metre.
- **Smoke covers the page's background by its brightness,** as fog does. Its real cover would fall into the four steps the
  light buffer keeps for the hull's edge.
- **Launchers fire from the turret that faces the target most,** with no check of its arc or of the hull in the way: missiles
  home. A Leviathan's therefore cross the inside of its ring for some eight seconds before they are seen from the front.
- **Ours: the speed.** Unless the page gives one for the slot (`speeds` of `setActive`), it is the most common speed among the
  published missiles of the group, with no skills and no choice of ammunition. It is keyed by slot, since two launchers of a
  type can hold different charges, and taken as the launcher fires. A pilot's skills and hull raise it, so a recorded volley climbs away faster after its coast: a Drake's
  heavy missiles fit about twice the listed speed best.
- **Ours: the target** is the shared point of `src/target.ts`, not a damage locator on a ship. The missile's ball starts at the
  ship's centre and keeps one speed.
- **No impact.** There is no ship to hit, so a missile goes out at the target with no explosion.
- **The wander starts on a whole step of its noise,** a multiple of 16, as the engine seeds it with the low bits of an aligned
  address. **Ours: the noise** uses its own gradients, and all smoke is drawn before the flames, not sorted by depth.
- **The flash and jet at the tube** come from the launcher's firing effect: see
  `20261230-085000-firing-effects-send-out-their-particles.md`. **Not drawn:** shadows on the smoke.
- **Not a kind:** bomb launchers (862) fly unaimed and need another flight; festival (501) and defender (512) launchers do
  not fire at a ship.
