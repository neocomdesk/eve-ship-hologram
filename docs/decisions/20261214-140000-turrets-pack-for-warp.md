# Scope decisions — Turrets pack for warp

_Recorded 2026-12-14. Issue neocomdesk/neocom-desk#7476. Replaces the "drawn at their bind pose" bullet of
`20261214-090000-the-ring-ship-draws-the-fits-turrets.md`._

- **At rest a turret plays its `Active` clip; in warp it packs.** The warp toggle plays the turret gr2's `Pack`
  clip, then holds `Inactive`; back to rest plays `Deploy`, then `Active`. These are CCP's own transitions:
  `EveTurretSet.EnterStateDeactive` plays `Pack` then `Inactive` from the idle state, `EnterStateIdle` plays
  `Deploy` then `Active` from the deactive one, and a set that is mounted goes to idle (`Active`) (CEJS
  `trinity/eve/attachment/turrets/EveTurretSet.js`, Trinity `EveTurretSet.cpp` 2728-2839;
  `wrap/objects/TnySlot.js` mounts and calls `EnterStateIdle`).
- **Which state the game picks in warp is not in CCP's renderer.** Neither CEJS nor Trinity ties a ship's
  `IsWarping` to its turret sets; the game's client code that calls `EnterStateDeactive` is not public. Packing in
  warp is the owner's call from the game (an exhumer's strip miners fold in warp), checked against the CEJS spike
  (`feat-hulk-inactive.png`, `feat-megathron-inactive.png`: the strip miner folds to a dome, the blasters sink into
  their housing). Not checked against a recording of the game.
- **The clips are fitted with the hull's own move fitter**, as a hull's warp is: the turret's `Active` clip is
  its idle pose and `Pack`, `Inactive`, `Deploy` take the warp clips' places (`rest>warp`, `warp`, `warp>rest`).
  For the two turrets checked, `Active` equals the bind pose. Vertices are rigid on one bone each, so no
  blending. A turret has at most 20 moving bones (the most in build 3820848 is 18); one with more stays at its
  bind pose.
- **A turret takes its own time.** `Pack` runs 4.6 s on the Neutron Blaster Cannon and 5.7 s on the Modulated
  Strip Miner, and holds still for its first seconds; the hull's warp clips run their own length. Both start
  from the same `setWarp` call. With `animate: false` the turret jumps to the end pose.
- **The base clip (`bottomClipHeight`) cuts the posed turret**, so a part that packs below the base goes out of
  sight. CCP hands the height to its shader as `baseCutoffData`; whether that shader cuts the posed or the bound
  position was not checked (its code is not in CEJS).
- **No aiming, no firing, no reload** (owner decision). `Fire`, `Reload` and the aiming bones' tracking are not
  read.
- **A hull with no warp clips of its own shows no warp control** (`hasWarp`), so its turrets do not pack in the
  app today. The viewer packs them when `setWarp(true)` is called all the same.
- In build 3820848, 90 of 97 turret models have a warp pose. Five stay at bind pose because a bone is not bound
  where its skeleton puts it (the 150mm and 200mm AutoCannons, the 150mm Railgun, the small salvager, the gas
  strip miner), one has no clip that moves it, and the XL clone bay's set cannot be read.
- **The data is new files and keys only**: `turrets/<model>-pose.<hash>.json` (`moves`, and `warp` when the
  model packs), named by a new `pose` key on the model's entry in `turrets/index.<hash>.json`. The turret meshes
  and every other key stay as they were. A client from before ignores `pose` and draws the bind pose; a client
  with a build from before finds no `pose` and draws the bind pose.
