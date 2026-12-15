# Scope decisions — Planes ride the bones that move them

_Recorded 2026-12-15. Part of neocom-desk #7482. Replaces the "Not done" plane bullet of `20261214-110000-planes-blink-and-hang-on-still-bones.md`._

- **A plane on a bone that has a part rides it.** `pickPlanes` takes `boneParts`; a skinned-set plane whose bone has a part number carries it as item number 32, after the blink fields (steady `1, 0, 1, 0` when it does not blink). Before, a plane on a bone that moves only in warp stayed at its rest place, and one on an idle-moving bone was left out.
- **Without a part the old rule stands:** a plane on a still bone is drawn at rest, on a moving bone with no part it is left out.
- **The viewer** adds a per-plane part attribute and poses the plane corners with the same full pose as flares (`riding`, `turnedBy`); the plane program takes `centre` and `size` and the full pose uniforms. The same ship-space bone delta applies as for riders, exact because a plane's frame is the ship's.
- **The data is additive.** Item numbers 1 to 27 (31 with a blink) are as before; an older client ignores number 32 and draws the plane at rest.
- Checked on `gb1_t1`, `ci2_t1`, `tgc01_t1`: plane counts unchanged, 2 to 16 distinct parts now carried.
