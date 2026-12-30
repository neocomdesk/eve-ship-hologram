# Scope decisions — Mining, tractor and salvage beams are sampled

_Recorded 2026-12-30._

- **The look is the turret's own firing effect.** The client's effect graphics for `effects.Laser`, `Mining`,
  `CloudMining`, `TractorBeam` and `Salvaging` are all 0: what is seen comes from `turretFiringEffect` in the turret file, as
  for guns. These files hold `EveStretch3` (miners, gas) or `EveStretch` (tractor, salvager) trees of plain effect meshes, not
  the `EveStretch2` strips guns use. The entropic (Triglavian) miners do use `EveStretch2` and are read as guns are.
- **Sampled, not re-run,** as command bursts are. The pipeline evaluates the curves and expressions and writes rows. What
  depends on the camera's distance or the beam's length is sampled at both ends of its range and is taken to be linear
  between them.
- **Placed as the engine places them** (`EveChildModifierStretch`, `EveStretch::UpdateSyncronous`): the source at the muzzle
  facing the target, the stretch halfway and as long as the way, the end at the target facing back.
- **Phases:** `Firing_CS` runs `idle_2_firing`, holds its last moment, and runs `firing_2_idle` on switching off. A tractor
  plays its `play_start` again each cycle. A salvager's file has no curves of that kind, so it is on or off.
- **The hold is still but for scrolling textures.** The curves are constant between the two ranges in all these files (a
  mutadaptive repairer's are not: `20261230-084000-vorton-arcs-and-remote-modules-are-beams.md`). The
  critical-hit and waste curves are left at rest: they show results that the viewer does not know.
- **A float texture brighter than white** is stored against its peak, and the layers that use it are brightened by that peak.
- **Ours: the shared target.** Range and orbit are those of `src/target.ts`, as for guns, though miners reach less far. The
  muzzle's own matrix is taken as the turn toward the target.
- **Not drawn:** the particle systems (rock dust at the target, gas along the way) and the lights these effects cast on the hull.
- **Slots, not effects, make the kind.** Groups 54, 464, 483, 737, 2004 and 4138 are `mining`, 650 `tractorBeam`, 1122
  `salvager`, so mining and salvage drones, which share the dogma effects, are not listed.
