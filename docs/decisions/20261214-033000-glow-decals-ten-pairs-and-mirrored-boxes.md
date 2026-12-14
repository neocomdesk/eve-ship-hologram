# Scope decisions — Glow decals: ten texture pairs, mirrored boxes drawn

_Recorded 2026-12-14. Replaces the limits and the mirrored-box points of the two 2026-12-11 glow decal records._

- **A hull keeps up to 10 pairs of textures and 48 glow decals.** The pair limit of 4 was what cut seven hulls; none lost a decal to the old count of 16. The most any hull wants is 10 pairs and 39 decals. Each pair is one more draw a frame: on the 39-decal hull, without vsync on a desktop GPU, about 158 to 133 frames a second.
- **The viewer draws at most 16 decals at once and splits a longer set into more draws**, so the shader's uniform arrays stay as they were.
- **A glow decal in a mirrored box is drawn.** Its box rows are divided by the signed extent, so the coordinates, a ring's lean and a flat decal's facing mirror together. New lights on outward faces were seen on two of the eight hulls; on the rest the added glow is too small to pick out.
- **Glow decals in a faction's own sets are still left out:** 11 decals on 3 hulls, which would need glows keyed by hull and faction.
