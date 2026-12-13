# Scope decisions — Faction decal sets, split paint areas and mirrored glow rings

_Recorded 2026-12-13._

- **A hull draws the decal sets of its faction's visibility groups, not only the plain `primary` set.** This replaces "event sets (`visibilityGroup`) are left out" in 20261207-215821: a faction's own group (`frostline`, `orebase`) is its everyday look, not an event. Primary decals are picked first, so the 16-decal limit only ever drops faction extras.
- **Areas that share a normal map and differ in material map are separate parts.** A set is named after its material map too when that map is not the albedo's own.
- **Every plain `primary` sprite set is read**, not the first only. Lights of the unskinned sets follow no bone.
- **A glow ring in a mirrored box is drawn.** This narrows 20261211-171835: only flat glow decals in a mirrored box are left out, since a ring keeps its whole box.
