# Scope decisions — Firing effects send out their particles

_Recorded 2026-12-30._

- **What:** the particle emitters in a weapon's firing effect are drawn: a launcher's flash, jet and smoke, the shell smoke of
  autocannons and artillery, blaster and rail sparks, the dust of mining lasers, strip miners, ice and gas harvesters and
  salvagers, and both ends of a vorton arc and a Triglavian beam. Lasers, tractor beams, the mutadaptive repairer, the Jove
  turrets and the beams of remote modules hold none.
- **Data:** `look.sparks` in the turret's `weapon` file, a list that may be absent. A viewer without the key ignores it, and
  data without it draws as before. Each spark is an emitter as `src/emitters.ts` reads it, plus `place` (its stretch, then
  0 for the muzzle or 2 for the target), `rates` (`[time, a second]` rows on the stretch's own clock), `rate` (the peak),
  `slots`, and where they apply `most` (the system's own limit), `inherit`, `fluid` and `tints` (colours by time).
- **The rates are sampled** from the effect's curves in the span the turret plays when it fires (`idle_2_firing`, or the whole
  curve where the file has no such range), then thinned to 0.4 % of the peak.
- **`fluid`** is the engine's `Tr2ParticleFluidDragForce`: drag grows with the square of the speed, and is solved from birth.
- **`UseWorldScale` divides the stretch.** `1layerdynv2` and `2layerdynmaskv2` multiply a particle's size by the emitter's
  scale and divide `VelocityStretch` by it, since the speed is already scaled. The mask shader also divides the speed, so its
  stretch goes by the scale twice. The build writes both, so a cruise launcher's
  burst is small puffs and short sparks, not one long jet. The same rule holds for a hull's own sprites.
- **A sprite fades in front of a surface,** over the last third of its size, as both sprite shaders do. It reads the depth copy
  that the weapon layers share, taken only while a firing effect's particles are in sight. A hull's own sprites do not fade:
  they would need that copy in every frame of an idle ship.
- **Where they live, as in the engine:** a GPU particle stays in space from its birth with a share of the muzzle's speed; a
  CPU particle moves with the muzzle.
- **One bad spark leaves out only itself:** a texture that does not load drops the sparks that use it, not the weapon.
- **Not drawn:** systems drawn with `2layermask`, `3ddyndecalv2`, `1layerdyndecalv2`, `motionvector` or
  `1layerdyndistortionv2`. The build reports them. `Tr2StaticEmitter` belongs to command bursts and is not read here.
- **Checked** against recordings of a Hawk, a Drake and a Raven: the glow, the spark that stays at a light launcher's tube for
  half a second, the golden puffs of a heavy one and the blue burst of a cruise one are at the same place and time. On a
  moving ship the game's jet drifts astern; ours stands still.
