# Scope decisions — Siege and warp play what the game fires

_Recorded 2026-12-29. Replaces "Effect curve sets are not played in siege" and the event-fired propagators of
`20261229-140000-propagators-an-idle-ship-fires-are-drawn.md`._

- **Siege is the hull at rest with `InSiegeMode` 1.** The controllers are walked again, a curve set with no siege range
  keeps the range it plays at rest, as the game leaves it, and what differs is written
  under new keys: effect layers and flares (`effectsInSiege`), point and spot lights (`pointLightsInSiege`,
  `pointConesInSiege`, `spotLightsInSiege`), fog, flames and particles (`fogInSiege`, `flamesInSiege`,
  `emittersInSiege`). A siege range is read a quarter second in, since some curves switch just after it starts.
- **The way into and out of siege is a crossfade over the siege clip.** The shapes of the `StartSiege` and `EndSiege`
  curves are not played.
- **Propagators are timed from the event:** entering siege (`emittersOnSiege`), leaving it (`emittersOnSiegeExit`)
  and leaving warp (`emittersOnWarpExit`). The state machines are walked through their transition states, waiting
  what `StateTime()` and `CurveSetTime()` ask. A looped range fires again each loop.
- **A looping propagator that only siege or warp shows runs while held there** (`emittersShownInSiege`,
  `emittersShownInWarp`): the Amarr and Caldari dreadnoughts' smoke.
- **The idle cycle starts over on leaving warp.**
- **A hull with no siege pose still takes its siege look,** and `hasSiege` says so.
- **The Porpoise's siege glow covers much of the view.** It is the file's 32 km soft flare at its stored brightness.
- **Not drawn:** undocking (the viewer has no such event), the flare quad at each burst, particle systems of a
  propagator that are not GPU emitters or mask sprites, smart lights in siege, glow decals and hull lights (they are
  not effect files). A propagator that names a locator set the hull spells differently (`Exhaust` against `exhaust`
  on `orede1`) finds none.
