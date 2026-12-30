# Scope decisions — Vorton arcs and remote modules are beams

_Recorded 2026-12-30._

Read from the client's `code.ccp` (`ChainWeaponEffect`, `TriglavianBeam`, `LocatorStretchEffect`, `EveStretch3`), its effect
graphics table, the effect files and the engine's public source. All are drawn with the machinery of
`20261229-286000-mining-tractor-and-salvage-beams-are-sampled.md`, at the shared target of `src/target.ts`.

## Vorton projectors (group 4060, kind `guns`)

- **Two effects a shot.** The turret's own firing effect is only the glow at the muzzle. The arc is a second file,
  `chain_<size>01_t1_fx_stretch_01a`, which the client plays from the active turret's first muzzle to the target.
- **One jump.** The client adds an arc for each further target it hits. We have one target, so only the first is drawn.
- **One shot, three seconds.** The effect's own state machine takes `IsFiring` back, so it runs once a cycle and is off for
  the other half. Its curves step through a texture atlas, so each step is sampled at its start and just before its end.
  The last row is dark: the engine stops drawing the effect then, though one of its small arcs never switches off.
- **The third map is a gate, sampled as brightness.** The bolts' shader multiplies a third diffuse map, a gradient that the
  curves slide past, black before and after the strike. Each row takes the mean of the part of the map it shows. Ours: the
  bolt lights along its whole length at once, where the game's runs along it in a quarter of a second. Beams that hold, such
  as the miners', keep the even half that stands for a third map elsewhere.
- **Blue.** The arc's `Charge_CS` opens on its range `Blue`. Miners have a range `None`, and keep it.

## Mutadaptive remote armour repairers (group 2018, kind `remoteRepair`)

- `play_start` opens the beam in six seconds and `play_loop` waves it from then on, so the file has a `hold` that repeats.
  Curves that only wrap a texture around are stored as the scroll's speed. It has no closing curves: off is off.
- **Left out:** the heat that `play_start` adds over its first minute, and the client's intensity, which grows from 0.3 to
  1.3 as the module spools up. The file's own intensity of 1 is used.

## Remote modules without a turret

- **Kinds,** by dogma effect: `remoteRepair` (shield, armour, hull), `capacitor` (transfer, neutraliser, nosferatu),
  `electronicWarfare` (warp disruptor and scrambler, ECM, sensor dampener, tracking and guidance disruptor, target painter),
  `remoteBooster` (sensor, tracking), `scanner` (cargo, ship, data and relic analysers), `entosis`.
- **From the hull's edge.** The client starts them where the way to the target leaves an ellipsoid about the ship: 1.2
  half sizes of its box for `LocatorStretchEffect`, 1 for `EveStretch3`, and its middle on a hull with a side of 10 m or less.
- **The art of the old kind lies along -z.** `EveStretch::UpdateVisibility` turns the way by an arc from forward here, and uses
  the muzzle's own transform for a turret. The meshes of all these module files run from 0 to -1, those of the turrets from 0
  to 1, so the way is placed the other way round for a module.
- **Pace.** `LocatorStretchEffect` stretches its one pulse over the module's cycle. `EveStretch3` (shield, armour and hull
  repair, target painter) repeats its pulse at its own three seconds.
- **Ours:** two modules of one type share a beam, as their beams would lie on each other; a beam fades over half a second when
  switched off; the lens flares some of the files hold are not drawn.

## Not drawn

- **Only at the target, which is not shown:** stasis webifiers (group 65) and grapplers (1672).
- **On the ship itself, in the old transform files, which need machinery of their own:** smartbombs (72), burst jammers (80),
  sensor boosters (212), tracking and missile guidance computers (213, 1396), micro jump drives and field generators (1189,
  1533), capital jump modules (4769), warp disruption field generators (899), capital sensor arrays (1706), jump portals
  (590, 4127, 4184).
- **Superweapons** (588): effects of their own, of another size.
- **Bomb launchers, festival launchers and defenders** (862, 501, 512): see `20261229-288000-missiles-fly-the-games-own-flight.md`.
- **Hull repairers, interdiction nullifiers and signature suppressors** (63, 4117, 1154): overlays seen only on damage or
  borrowed from a hardener, see `20261229-284000-tank-modules-play-the-engines-impact-looks.md`.
- **Clone vat bays** (815): a one-off effect on the bay.
