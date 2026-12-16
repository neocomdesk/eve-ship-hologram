# Scope decisions — A SimplePrimary area's unnamed slots take the Primary area's, not its first

_Recorded 2026-12-15. Narrows the "lesser area fills with its first" rule of `parseFactionAreas`._

- **Symptom (neocom-desk #7530):** the Perseverance's three stern canisters and bow drum (hull area `tech_darkhull`,
  `areaType` 9 = SimplePrimary) drew white; the game draws dark metal with a light rim.
- **Cause:** a faction's area record is sparse. `frostline`'s SimplePrimary names only `material2` and `material3`
  (both `white_snow_matt`). The build copied that first name into all four slots, so slot 1, the one most of the
  part samples, was snow white instead of the faction's dark `grey_gunmetal_brushed`.
- **Rule:** a SimplePrimary slot the record leaves out takes the Primary area's material for that slot. Every
  other area type keeps filling with its first named slot; nothing shows those wrong.
- **Not proved:** the game's own rule (no CEJS source here). Chosen because it matches the game photo on the
  Perseverance and every faction's SimplePrimary names one or two of its Primary slots' materials.
- **Changed by a rebuild:** `skins.json` factions `orebase`, `ore_consortium`, `development`, `frostline` (area 9)
  and the `3585` and `3743` SKIN paint files. Hulls with a SimplePrimary area: `orede1_t1`, `orede1_fn`,
  `orede1_t2b`, `orede1_t2c`; only `orede1_t2c` shows a visible change.
