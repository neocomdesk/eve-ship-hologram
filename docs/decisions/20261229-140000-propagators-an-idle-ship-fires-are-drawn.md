# Scope decisions — The bursts an idle ship fires are drawn

_Recorded 2026-12-29._

Read from `EveChildEffectPropagator` and `EveChildInstanceContainer` (`carbonengine/trinity`).

- **A propagator fires only when something sets its `trigger`.** The file does not keep it, so a curve set or a
  controller's set-value writes it.
- **Drawn: what a controller of the effect file sets off while the ship stands still.** The viewer walks the states
  with `ShipSpeed()` 0 and `StateTime()` counting up until they come round, and repeats that cycle from when the ship
  is shown. Today that is the steam of `uwc01_t1` (its `steam` locators) and `uwf01_t1` (its own locators), about
  every five minutes.
- **`uwb01_t1`'s standing steam shows nothing.** Its propagator does not replay, so it clears its instances when its
  sphere's curve ends at 5 s, and their emitters start at 4.99 s.
- **Not drawn, because an event fires it:** undocking (`Docked_CS`), leaving warp (`ShipStandard_FxStandAlone`,
  `ShipStandard`), siege (`Siege_CS`), kill counts and the holiday fireworks. Their trigger curve is 0 in the range
  played at rest.
- **Not drawn though something fires it:** the Caldari and Amarr dreadnoughts' looping smoke (its container is
  hidden at rest, shown in siege or warp), a burst fired once as the ship appears (`mf4_t1`, `uw_mm01`,
  `mbc3_fn`), and `soctb1`'s `bdo` set, which no hull's faction wears.
- **Nothing sets the trigger of the carriers' automaton traffic** (`triggerMethood` 2 on `gca2_t1`, `mca2_t1`,
  `mca2_t2`), so it is not drawn.
- **The flare quad at each burst is not drawn.** Its brightness is at most 0.33 × noise × 0.01.
- **A burst's random numbers read as their middle:** the size of an instance, and `completeness` keeps that share of
  the locators, evenly spaced.
- **New key `emittersFired`** in `skins.json`, so a released viewer reads what it did.
