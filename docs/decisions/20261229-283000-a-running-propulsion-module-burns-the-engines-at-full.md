# Scope decisions — A running propulsion module burns the engines at full

_Recorded 2026-12-29._

- **Full is the game's own limit.** `EveBoosterSet2` takes its intensity from `0.8 × speed / maxVel`, up to 2, and the
  client sets `maxVel` once, from the ship as fitted. An afterburner (over 2.3 times the speed) comes to about 1.9 and
  a microwarpdrive passes the limit. Both are drawn at 2, against 0.5 at rest.
- **The colour stays:** only warp changes it.
- **The haze by the engines follows,** as it follows the booster intensity in warp.
- **The light the engines throw on the hull follows,** in reach and in brightness, as `AddBoosterLights` takes both from the
  intensity: four times the idle ones at full. In warp it stays at the idle level (see
  `20261229-280000-the-close-flame-is-drawn-with-both-of-its-shapes.md`).
- **Ours: 2 s up and down.** In the game the ship's own acceleration sets it.
- **Not drawn:** the brighter hull lamps some hulls have at speed. They follow `ShipSpeed()/ShipMaxSpeed()`, and
  whether the second rises with the module was not checked.
- **The two kinds of module look the same.** No difference was found in the files the viewer reads.
