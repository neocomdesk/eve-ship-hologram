# Scope decisions — The fog fades out when frames run slow (neocom-desk #7503)

_Recorded 2026-12-15._

- **The slow-frame guard fades the fog out over 1.2 s instead of cutting it.** `scene.dropFog()` used to clear every fog and flame layer on the frame the detector fired (90 frames averaging over 40 ms). It now starts a fade; the layers are cleared when it ends. Owner report: the fog "does a hard cut off after a few seconds".
- **The fog stays on by default.** The guard still fires only on real slowness. On an RTX 3060 under Windows Chrome the fog costs nothing measurable (frames hold the 120 Hz cap, 8.33 ms, with it drawn or skipped). Weak phones were never measured.
- **Particle emitters fade first, on their own.** Fog and flames fade on a later slow spell, so particle load alone does not take them.
