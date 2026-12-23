# Scope decisions — The Stormbringer's pack light stays out

_Recorded 2026-12-23. Part of neocom-desk #7540, scope 3._

- **Decision.** `lightPart` and the smart-light `placements` keep leaving out a light whose own `boneIndex` names a
  different moving part from the node that holds it. No light is added.
- **What is left out today.** One light, `pack_light` on `uwc01_t1` (blue, radius 20, inside the box on each wing).
  A full build names no other hull for a point light. (`gde1_t1` and `gde1_t2` leave out a sprite light and a
  spotlight for the wider reason that their bone has no part that can be bound; that is not changed here.) Its node already rides one part (3, or 24 on the mirrored wing)
  and the light's `boneIndex` 3 names part 1, so the file asks for two parts at once. The node's frame is the
  identity on one wing and a mirror on the other, so a derived part for an off-frame node would not settle it.
- **Why.** The owner's recording of the Stormbringer's preview shows no light around those boxes that the app lacks,
  so there is nothing to tell which of the two parts is right. The strips on the wing edges are a different thing.
