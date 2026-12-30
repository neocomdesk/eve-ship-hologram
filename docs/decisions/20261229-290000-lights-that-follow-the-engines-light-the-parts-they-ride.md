# Scope decisions — Lights that follow the engines are drawn, and riding lights light their part

_Recorded 2026-12-29. Replaces "a haze light that follows the engines" as a reason to leave a light out, narrows
`20261212-132000`, and replaces "a lamp lights the still hull only" of `20261214-235000`._

- **Haze and spotlight lights with `boosterGainInfluence` are drawn at the idle engine level.** `EveHazeSet::GetLights`
  multiplies their brightness by the booster gain, which is the engines' intensity: 0.5 here at rest. They were left
  out. On a Vedmak they are the 14 lights behind the red panels beside the rear block and the pod chevrons; 33 of
  343 hulls carry such haze lights. In warp they stay at the idle level.
- **A light that rides a part lights moving parts too.** `lampLit` kept every light off every bone but the first, so
  the pods could never catch the glow of their own chevrons. The rule was made for the Hulk, whose fixed trench
  lights reach through its domes, and still holds for lights fixed to the hull.
- **A haze light whose inner radius is at least 0.8 of its outer one keeps a fifth of its brightness.** The hull shader
  multiplies by `1 − min(inner / d, 0.8)`, which is exactly 0.2 over the whole reach of such a light, and both kinds
  on the Vedmak are such lights. Below 0.8 the factor changes with distance and is still left out.
- **Checked** against the owner's Vedmak recording from behind: the reddest hundredth of the panel reads (87, 4, 7) in
  the game and (85, 17, 14) here, that of the chevrons (114, 8, 14) and (128, 39, 36).
