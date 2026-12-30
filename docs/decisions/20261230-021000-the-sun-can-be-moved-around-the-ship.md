# Scope decisions — The sun can be moved around the ship

_Recorded 2026-12-30._

- **The sun is given as a direction and a height in degrees, from the ship's own bow,** by the `sun` option and
  `view.setSun`. `null` is the game's fitting scene, `(0.539, 0.539, 0.647)`, exactly as before. The game has no such
  control; this is the viewer's.
- **Only the sun moves.** The sky cube that lights and mirrors on the hull is the fitting scene's and stays, as it
  already does under every background. Baked occlusion has no direction, so it holds for any sun.
- **The shadow map is drawn again once per drawn frame, and only after a move.** A drag adds nothing measurable on
  the Hulk and the Dominix (16.7 ms a frame, idle or dragging, at 1200 by 760 on an RTX 3060).
- **Straight above and below work:** the shadow map's sideways axis comes from the direction alone, so it never
  collapses.
- **Spinning parts keep sampling the sky where the resting sun is.** That sample stands in for a blurred average of
  the sky, which does not change with the sun; their sunlight was already an average over the turn.
