# Scope decisions — Pulsing lights pulse with their lamps

_Recorded 2026-12-30. Replaces the lights held at the mean of their loop or noise in
`20261211-124108-the-ring-ship-is-lit-by-its-own.md`,
`20261214-120500-spotlights-and-lamps-cast-a-cone-on-the-hull.md` and
`20261230-070000-spotlights-in-effect-files-light-the-hull.md`._

- **A light's change is a factor on its mean colour,** made of the signals of
  `20261230-081000-effects-flicker-as-their-curves-say.md`. The lamp of the same curve reads the same signal at the
  same time, so the lamp and the light it throws rise together.
- **What pulses:** the lights of effect files with a curve or a noise (296 hulls in 1996 looks swing by more than
  half), and the noise of haze, hull and sprite lights.
- **Place, reach and order do not change.** Only the colours of the packed lights are written again, once a frame and
  only on a hull that has such a light, so whatever is built once from place and reach still holds. The mean picks
  which lights are kept.
- **New keys `lightWaves` and `lightWavesInSiege`:** the signals once, and for each hull and look the light's index,
  an offset, and pairs of a signal and a scale. A released viewer draws the mean, as before.
- **A hull's `moreLights` file has its own `lightWaves`,** as its lists are longer and their indexes differ.
- **While siege blends in, both sets of lights go on pulsing.**
- **`animate: false` shows the mean.**
- **Left at the mean:** a radius that swings (23 hulls, one in its own look), lights that move (4 hulls), lights on a
  moving part, and the lights of the two structures (`deamd01`) whose planes blink.
