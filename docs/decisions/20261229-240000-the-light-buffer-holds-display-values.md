# Scope decisions — The light buffer holds display values

_Recorded 2026-12-29._

- **The game's scene buffer holds sRGB display values, not light.** Its tone mapping pixel shader starts by turning
  the scene back to light. The hull, glass, decal, booster, motion ramp, two colour flare and `motionvector`
  shaders end by encoding their light to sRGB. Flare quads, haze, planes, spotlights, blink lights, banners,
  traffic, `particlev2`, `2layermask` and the `fx` and `ubershader` effects do not encode: their numbers are added
  to the display values as they are. Read from the disassembled dx11 `sm_depth` shaders.
- **The viewer now does the same.** It used to keep light in the buffer, so a raw 0.015 showed as about 34 of 255
  where the game shows single digits. That made the soft clouds of the Archon's haze and the discs on its pylons.
  Opaque hull brightness does not change, as encoding and decoding cancel out.
- **Engine glows, spotlights and blink lights are added before the tone curve,** as in the game. This replaces the
  "still add to the toned picture" and "divides the light by both together" bullets of `20261211-091631`, and
  "drawn after the tone pass" in `20261214-150000`.
- **The tone pass draws straight to the canvas** and does not divide by cover: the game also tones the resolved
  picture. The copy pass is gone.
- **Open.** The Archon's two rows of five lamps still have a halo about twice as strong as in the owner's recording.
  It comes from the spotlight sprite. Its size, facing, colour, texture and activation match the engine's source and
  shader, so nothing is tuned by eye.
