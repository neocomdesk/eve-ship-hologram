# Scope decisions — Effects flicker as their curves say

_Recorded 2026-12-30. Replaces the flicker held at its middle value of
`20261211-104650-the-ring-ship-draws-the-soct-hulls-energy.md`._

- **What was held still** is every curve a running curve set plays at rest: `TriPerlinCurve` noise, expressions with
  `noise` or a clock in them, and keyed loops. They drive the brightness, colour and edge light of effect layers, the
  light and size of flares, and where textures sit. 738 of the 1362 effect file uses have one that moves.
- **The build writes each driver as a signal, a small expression of the time,** and each number it moves as an offset
  and a scale of that signal. It finds them by drawing the file at 41 times and fitting what changes, so a driver is
  followed through whatever maths the drawing does. What follows no signal, or no product of two, stays still and is
  named by the build (`their flicker, held still`).
- **The noise is the engine's:** its Perlin table is seeded with 0, so it is the same in every client.
  `TriPerlinCurve` starts at a random time in the game and at 0 here.
- **A texture that slides whole turns over its loop is a constant speed,** and costs nothing.
- **Signals are worked out once a frame, on the CPU, and only while the viewer animates.** At `animate: false` the
  held values stand. The dearest hull takes 23 µs a frame, the middle one 3 µs. A hull whose effects do not move does
  nothing, and flares are uploaded again only where one moves.
- **New keys only,** which a released viewer ignores: `signals`, `flareLive` and `spares` on an effect set, `live` and
  `drift` on a layer. `scrolls` and every held value stay as they were.
- **`spares` are the layers and flares that are dark at rest and light up later.** They do not count towards the
  vertices a hull may carry.
- **Still held:** an effect that moves or turns as a whole on a curve (about 14 `_dw` looks, `deamd01`, `uw_mm01`,
  `tgde_01`) where the fit fails, and smart lights, which have their own.
