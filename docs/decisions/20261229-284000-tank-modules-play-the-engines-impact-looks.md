# Scope decisions — Tank modules play the engine's impact looks

_Recorded 2026-12-30._

- **What each module plays comes from its dogma effect.** Shield boosters (effect 4, and 4936 of the
  ancillary ones) play `effects.ShieldBoosting`, the shield hardeners `effects.ModifyShieldResonance`. Both are
  graphic 0: the client has no file for them and asks the engine for an impact animation, whose constants, noise and gradient are in the race's `damage` data. A damage control plays
  `effects.Invulnerability` (graphic 21258), a vanguard one its own (graphic 34698), both a mesh overlay.
- **The shield is the engine's ellipsoid,** from the hull's `shapeEllipsoidCenter` and `shapeEllipsoidRadius`, or from its
  bounds times √3/2 as the engine works it out. A hull with another kind of shield, or a race with no look, shows none.
- **Armour and hull repairers are not offered.** Their engine animation draws only over damaged armour or hull, and the
  viewer's ship is whole, so in the game too nothing would show.
- **A shield module shows in the first quarter of its cycle only,** strongest about a third of the way into that quarter
  (`Tr2ScalarFader`): half a second in every two for a small shield booster, 2.5 s in every ten for a hardener.
- **Armour hardeners are not offered, as their effect cannot be seen.** The engine draws them on whole armour
  (`effects.ArmorHardening`), as two noises times two gradients times the race's colour. With the game's own numbers
  that averages under a thousandth of white. Drawn, it changed at most 1.2% of the picture with the whole ship in
  view, and mostly under half of that, by a slow glint in the paint's own colour.
- **Left out:** the vanguard overlay's distortion layer, and other modules that borrow the damage control's overlay (warp
  core stabilizers, interdiction nullifiers, signature suppressors), since the overlay says nothing of them.
- **They play in warp and siege,** as they are drawn on the hull. A module without a cycle repeats every 10 s, the engine's
  usual duration.
- **Ours: half a second to fade** when switched off, and with `animate: false` the moment a quarter into the overlay, and
  the shield at its brightest.
- **Offered only when it can be drawn:** a kind is in `modulesFor` only when the build has its look.
