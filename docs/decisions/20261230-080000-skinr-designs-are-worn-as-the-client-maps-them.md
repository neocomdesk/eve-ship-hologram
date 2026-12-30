# Scope decisions — SKINR designs are worn as the client maps them

_Recorded 2026-12-30._

Read from the client's `cosmeticsManager` (the path a ship in space takes) and its disassembled v5 hull shaders.

- **A design is drawn as a paint.** `src/designs.ts` turns ESI's `GET /cosmetics/skinr/{skinr_id}` into the `Paint` a CCP
  SKIN gives, so decals, lights, blocked materials and turret materials follow the same rules.
- **Slots map to hull materials by the type's `factionID`** (`skinrSlotsToMaterials`), not by its SOF faction. An empty
  slot takes the faction's `Primary` material on every area, as the client names all four in the DNA.
- **`Darkhull` areas wear one material**, the tech slot's: the client swaps their material map for a flat one.
- **A pattern needs slot 5.** Slot 7 alone draws nothing. Pattern materials are taken in order from the slots that
  are filled (6, 8), and one that is missing is black, as Carbon's zero parameter.
- **Blend modes**, with `m1` and `m2` the masks: normal lays `m1` then `m2`; `subtract` lays `max(m1 - m2, 0)` and
  `exclusion` `m1 + m2 - 2·m1·m2`, both in the first material and on the first pattern's areas only; `nested` lays `m1`
  then `m1·m2`; `nested_inverted` lays `m1` then `(1 - m1)·m2`. The flags for the areas are applied after the blend.
- **No pattern on cutout areas.** The client puts the masks on opaque areas only, and `quadsailsv5` reads none.
- **`clamp-to-border` in the static data is the edge where a pattern ends**, `clamp-to-edge` repeats its last pixel.
- **The design is untrusted input.** Any malformed field refuses the whole design; an ID the build does not know only
  leaves that piece out. A design for another hull is refused.
- **Masks are lossy WebP at quality 60, up to 2048 pixels.** Over 40 masks the mean error was under half a level of 255,
  at a quarter of the lossless size; at 1024 pixels 1% of the pixels moved by more than 32 levels.
- **Types under the "No custom skins" slot configuration are left out**, which are also the only ships without
  a projection in `cosm_blank_projection`.
- **Checked** by running the client's own `quadv5`, `quadheatv5` and `quaddetailv5` pixel shaders beside ours on the same
  masks: the paint they lay agrees to 0.00003 in every blend mode, and past the mask's edge both when it repeats and when it holds its last pixel.
- **skinr.space draws black where a `clamp-to-edge` pattern passes its edge.** The client's shader clamps the position
  there and reads the edge pixel, so the viewer does too.
- **The app learns what became of a design** by a fixed code, as a refused one looks like the type's own paint.
- **Not done:** solid child meshes (the Orca's cranes) take the coats but no pattern, as with CCP SKINs. `quadoilv5` areas read no pattern in the game but wear one here, as they do with CCP SKINs.
