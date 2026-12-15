# Scope decisions — A bone that carries only planes is a part (neocom-desk #7503)

_Recorded 2026-12-15._

- **A skinned plane set's bones are measured and numbered like a bone with vertices.** Until now a bone numbered as a part only if a shown vertex sat on it, so a plane on a bone that carries nothing else (`cf1_t1`, bones 23 and 25) got part 0 and never rode. `boundParts` takes `planes` (the bones of the skinned plane items, `planeBones`), adds them to `drawn`, and hands them to `partEntry` as `carried`, which keeps them among the used parts. A `cf1_t1`-only build changes the planes' part column, adds two moves rows and a new warps file; nothing else.
- **The turret layer keys its models by the loaded turret, not an index.** The two loaders number their models from 0 separately, so the layer's cache could in principle return one hull list's model for another's. `PlacedTurrets` no longer carries `model`.
