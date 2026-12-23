# Scope decisions — A SKIN wears its faction's riders

_Recorded 2026-12-23. Part of neocom-desk #7540. Replaces the last sentence of "Left out" in `20261216-140000-riders-off-the-ships-frame-ride-a-derived-part.md`._

- **`riderSets` is one of the keys a SKIN's look replaces**, written into the paint's `looks` and read through it the
  way `effectSets` is. Before, a ship in a SKIN whose faction differs from its own kept its own faction's lights on
  moving parts, and the rider sets keyed by a look faction were built and never read.
- **`null` means the SKIN faction has none**, so the type's own riders are not drawn. A paint file from before the key
  leaves it out, and the type's own riders are drawn as before.
- **`skins.json` loses the rider sets no type wears by itself.** Only a look names them, and the look now carries the
  file name. An older viewer reads `riderSets` for the type's own faction only, so it draws what it drew.
- **The game shows these lights.** SKIN previews recorded on 2026-12-23: the Bowhead in Radioactives Reclamation
  (`mining2021`) has two striped panels and a triangle lit on its side; the Damavik and the Vedmak in Hadean Horror
  (`triglavianalien`) glow on the inside of both arm tips. The previews show the ships at rest, not in warp.
