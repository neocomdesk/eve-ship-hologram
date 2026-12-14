# Scope decisions — A SKIN's materials skip the slots a hull area blocks

_Recorded 2026-12-14. Replaces the `blockedMaterials` bullet of `20261214-184500-the-ship-wears-ccps-skins.md`._

- **Carbon skips a `mesh?` material on a slot the area blocks** (CEJS `sof/EveSOFDNA.js`
  `GetMeshAreaParameter`: `blockedMaterials & (1 << slot)` drops the DNA material, and the faction's area
  material applies). Most often a hull's glass blocks `material1`, so a SKIN no longer paints the canopy.
- **Kept per hull and area type**, a new `skins.json` key `blockedMaterials`: `{ hull: { type: bits } }`. 171
  hull files name a block; on 156 every area of a type agrees. On the other 15 (`ab1_t2`'s reactor areas hold 12
  and 0, for example) the viewer has only one paint per type, so that type blocks nothing and the build says
  so. Per-area runs would fix those; left out.
- **The viewer** keeps the unblocked materials for the turrets (Carbon's turret lookup passes no block) and
  gives each blocking type its own area paint.
- Checked on the Maller (`ac1_t1`) in Aurora Universalis: the canopy keeps the Amarr glass.
- **Older clients** ignore the key and paint the blocked slots as before.
