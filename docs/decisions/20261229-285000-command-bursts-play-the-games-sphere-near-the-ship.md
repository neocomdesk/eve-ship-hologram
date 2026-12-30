# Scope decisions — Command bursts play the game's sphere, near the ship

_Recorded 2026-12-30._

- **The look is the client's file for each kind:** `effects.WarfareLinkSphere` with the suffix Armor, Shield, Skirmish,
  Information or Mining, graphics 21377 to 21381, picked by the burst's dogma effect (6732 to 6736). Its `play_start`
  curves run 10 s or 15 s at the start of each cycle, so a burst with a cycle of a minute is dark for most of it, as in
  the game.
- **Sampled, not re-run.** The pipeline samples what the curves move four times a second and the client blends between
  samples, so the client needs no expression reader. A noise curve gives its mean.
- **Ours: three ship radii.** The game scales the sphere to the burst's range, about 15 km, where the camera sits deep
  inside it. The viewer looks at a ship from a few radii away, so there the sphere would be out of frame at once.
- **Ours: warp hides it.** With `animate: false` it shows the moment a quarter into the effect.
- **Not drawn:** the particle system at the end point, and the smaller effect on each boosted ship (`WarfareLink`,
  graphics 21382 to 21386), which plays on other ships.
- **An L8A8 texture is read as grey with an alpha.** One lightning texture of the information burst is stored that way. The
  format's name is the only evidence for that; the client's own loader was not seen.
