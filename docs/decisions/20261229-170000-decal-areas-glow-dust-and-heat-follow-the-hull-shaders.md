# Scope decisions — Decal areas, window glow, dust and heat follow the hull shaders

_Recorded 2026-12-29._

Each rule below is read from the disassembled v5 hull shaders and the engine source, not tuned by eye.

- **A hull's `decalAreas` are drawn.** The game appends them to the opaque batch with `SOT_CLIP`: a pixel whose paint
  mask is 0.502 or more is discarded. `pipeline/mesh.mjs` packs those of the `quadv5`, `quadsailsv5` and `quadoilv5`
  shaders that no other area covers. Wreck decal areas stay out.
- **`quadsailsv5` areas, not only decal ones, discard at the same paint mask.** Its `Main`, `Depth` and `Picking`
  pixel shaders cut; its `Shadow` pass does not, so a sail's shadow stays whole.
- **Window and light glow is `GlowMap^2.4` times the glow colour, with no time term.** This replaces the linear map and
  the pulse the viewer had made up.
- **Hull and decals mix a clean and a dusty finish by the dirt map**, with `dirtdetailnoise` tiled 20 times. The dirt
  level is the game's default, 0.
- **`quadheatv5` areas glow by the heat shader**: two scrolling samples of the heat noise bend the glow map's
  coordinates, and the colour is the faction's `Booster` set for hull areas, `Reactor` for reactor areas and white
  elsewhere. They draw no window glow. The shader's gate on engine intensity is open at every intensity the viewer
  uses, so it is not coded.
- **Not done:** `quadheatdetailv5`, holes in the shadow pass, and paint switched off on opaque areas.
