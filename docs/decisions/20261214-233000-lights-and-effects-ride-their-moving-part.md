# Scope decisions — Lights and effects ride their moving part

_Recorded 2026-12-14. Part of neocom-desk #7482, item 1._

- **An effect, smart light or lamp under an `EveChildModifierAttachToBone` on a moving bone now rides that bone's
  part** instead of being left out. CEJS `trinity/eve/child/modifiers/EveChildModifierAttachToBone.js` applies the
  bone before the node's own world frame, so riding in ship space is right only when that frame is the identity
  ("on the ship's frame"); a node off it is still left out, with a build line.
- The part is the existing `moves` part number of the bone (`numbers`); no rows are added to `moves`. A bone with
  no part (it does not move) stays still, as before.
- `bindingStates` is now worked out for every hull with moves, so hulls whose bone states were unknown (e.g. the
  Dominix `gb1_t1`) place their planes and spotlights by the same rule. In the sample build this changes
  `planes`, `planeTints` and `spotLights` for `gb1_t1` only.
- **The data is new only**: `skins.json` gains `riderSets` (`"<hull>__<faction>"` → file name) and the files
  `effects/riders-<hull>.<hash>.json` (`meshes`, `layers` with `part`, `flares` of 16 numbers plus the part,
  `lamps` of 13 numbers: spot row plus the part). No existing key changes meaning. An older client never reads
  `riderSets`, so it draws what it drew before (these items were already left out).
- The viewer draws rider layers and flares with the effect programs, which now take the full pose
  (`spinPrograms`) and a per-layer `part` uniform / per-flare fifth attribute; 0 leaves an item where it is.
- Checked on the Rifter (`mf4_t1`, 12 smart-light flares on `TopPlate_L`, part 47): they sit on the plate surface
  in the posed idle. Executioner (`af4_t1`) gains 2 layers on its front rotors (parts 3, 4).
- **Left out:** drawing rider `lamps` (point lights that would need re-placing in the light block each frame; the
  data is written, the client ignores it), and nodes placed off the ship's frame.
