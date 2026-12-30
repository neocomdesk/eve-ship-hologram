# Scope decisions — The tone curve is Uncharted 2, as the fitting window uses

_Recorded 2026-12-30._

- **The curve is Uncharted 2 (Hable), not the ACES-like one.** `res:/dx9/default/postprocess.black`, which the fitting
  scene falls back to, sets the tone mapping `method` to 0, Uncharted 2 in `Tr2PPTonemappingEffect`. The slope, toe,
  shoulder, white clip and blue correction the viewer used belong to the ACES method, and the client's
  `tonemapping.sm_depth` (build 3857798) has no such branch.
- **Constants:** shoulder 0.125, linear 0.25, linear angle 0.1, toe 0.15, toe top 0.021, toe bottom 0.3, white 2.5.
  They are the C++ defaults, and the constructor in the client's `_trinity_dx11.dll` holds the same numbers. The
  shader doubles the light before the curve, and does not double the white.
- **Exposure is fixed at 1.1309.** The same file switches on dynamic exposure: 0.55 over a measured brightness that
  cannot fall below 0.4863. That floor holds for a ship on black. The game darkens the picture further only when
  more than a few percent of the window is bright, as with a white hull that fills it. This is not modelled, so white
  hulls clip more here than in the game. It is also off in the game at low post-processing quality.
- **The curve's result is encoded with the sRGB curve,** in the same pass, as the game's shader does. Bloom stays out
  (`20261214-210000`), and so do dynamic exposure and film grain.
- **What changes, with `20261230-010000`.** Mid tones are brighter, darks deeper and colours richer. Over 12 hulls from
  two sides the mean luma goes from 54.8 to 59.5 of 255, the near-black share (below 12) from 9.8% to 17.6%, and the
  clipped share from 0.15% to 0.84%. The worst are the Astero at 3.9%, the Revelation at 4.7% and a white and green
  Dominix SKIN at 17%, which keep their panel lines.
- **The Triglavian olive (`src/materialFixes.ts`) stays.** With the published material the hull is still red-brown.
- **The backdrop does not go through this curve** and looks the same.
