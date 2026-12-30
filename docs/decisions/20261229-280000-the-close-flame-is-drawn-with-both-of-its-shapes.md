# Scope decisions — Engine flames are drawn as the game draws them close up

_Recorded 2026-12-29. Replaces the `BOOSTER_LOD_HIGH`, `atlasIndex1` and `lightScale` exclusions of
`20261214-150000` and the engine recolour of `20261223-203000`._

- **Cause.** The viewer drew `BOOSTER_LOD_LOW`, the flame the game uses far away: one shape and one gradient. Close
  up, as in Show Info, the game draws `BOOSTER_LOD_HIGH`: two shapes, each with its own gradient, scroll and noise
  octaves, stirred by a 3D noise map, with no flicker and no doubling. On a Vedmak that is a wide cream core inside
  a pink fringe. The far flame alone came out white, and the red put in its place by hand hid that.
- **The close flame is ported from the disassembled `boostervolumetric` shader** (`closeFlameShaders`). The hand
  picked Triglavian engine colour is gone: the race file's colours now give the game's.
- **Boosters light the hull behind them** (`AddBoosterLights`): one point light per booster, `lightRadius ×
  lightScale × intensity` of the item's width in reach, in the race's `lightColor`, with no inner radius. The
  flicker is not drawn and the lights stay at the idle level in warp.
- **Data, new keys only.** A race in `boosterLooks` gains `close` (the second gradient and both shapes) and `lamp`
  (offset, radius, colour); `boosterLooks` gains `closeNoise`; `boosters[hull]` gains `closeCells` and `lampScales`,
  one number per item. An older client ignores them. This client draws the far flame and no booster light when they
  are missing, so it needs a data build to show either.
- **Idle stays at intensity 0.5.** Show Info runs at 0.7. On a Vedmak from behind, the share of the flame crop over
  (200, 150) is 30% in the game, 29% at 0.5 and 35% at 0.7; the brightest tenth reads (251, 242, 211), (255, 202,
  175) and (255, 224, 205). The camera angle is matched by eye, so these are rough. At 0.7 the flames are longer
  and paler.
