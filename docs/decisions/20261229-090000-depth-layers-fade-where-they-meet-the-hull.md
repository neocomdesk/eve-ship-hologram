# Scope decisions — Depth layers fade where they meet the hull

_Recorded 2026-12-29._

Read from CCP's compiled `ubershader.sm_hi` and `ubershaderinstanced.sm_hi` (`res:/graphics/effect.dx11/`, client
build 3857798).

- **`UBER_DEPTH_ON` is a soft fade against the solid scene behind a layer.** The whole output is multiplied by
  `saturate((scene − ahead) / span)`, where `scene` is the distance along the view to what the depth map holds at
  the pixel. The effect's `Depth` is in metres. This replaces the notes in `20261211-104650` and `20261214-060000` that left it out.
- **`ubershader.fx`:** `ahead` is the distance of the point moved `Depth` metres along the world's z axis (not the
  view's), and `span` is half the length of the layer's own z axis, in metres. `Depth` defaults to 10.
- **`ubershaderinstanced.fx`** (smart light beams): `ahead` is the point's distance plus `Depth`, and `span` is
  `Depth`. It defaults to 1.
- **The two-sided shader has no such option.**
- **The data is additive.** A layer carries `soft`: `[along world z, along the view, span, span per length of its
  z axis]`, lengths in hull sizes. A client from before draws the layer without the fade.
- **The world is the ship's own frame,** as for everything else the viewer draws: the ship never turns, the eye
  does.

## Not verified

- No recording of the game was compared.
