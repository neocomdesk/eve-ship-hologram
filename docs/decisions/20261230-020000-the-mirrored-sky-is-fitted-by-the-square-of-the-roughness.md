# Scope decisions — The mirrored sky is fitted by the square of the roughness

_Recorded 2026-12-30._

- **How much of the sky a surface mirrors is fitted on `1 - roughness²`,** where the viewer's hull shader used
  `1 - roughness`. In the client's `quadv5` pixel shader (build 3857798, dx11 `sm_depth`, disassembled) the fit's
  constants (1.0417, 0.475, 0.0182, 0.25) multiply `1 - r²`, with `r` one less the gloss. All ten quad shaders, the
  two decal shaders with a finish and the turrets' `quadv5` do the same, for the clean finish and the dusty one.
- **The viewer's glass already did.**
- **It shows most on dark hulls seen from the side away from the sun.** Over 10 hulls from two sides the mean luma
  goes from 58.4 to 59.2 of 255 and the near-black share (below 12) from 13.4% to 12.1%. The Maelstrom from behind
  gains most (29.1% to 23.2% near-black). Clipping does not change.
