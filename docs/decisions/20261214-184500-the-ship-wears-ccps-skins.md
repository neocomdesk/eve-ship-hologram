# Scope decisions — The ship wears CCP's SKINs

_Recorded 2026-12-14._

- **Every CCP SKIN of a type is listed and can be worn; SKINR player designs are not.** The list is the static
  data's `skins.jsonl` rows with `visibleTranquility` (5,840 rows on 373 built types in build 3820848), named by
  `skinMaterials.jsonl`'s English `displayName`, one entry per type and material set (8 duplicate pairs dropped,
  the lowest skin ID kept), sorted by name. A SKIN whose faction file is missing (`halloween_19_duvolle`) is not
  listed.
- **A material set is read as Carbon reads the DNA built from it** (ccpwgl2
  `runtime/api/providers/TnySkinApiProvider.js` `BuildSkinDna`; CEJS `sof/EveSOFDNA.js`):
  - `sofFactionName` replaces the type's faction; absent, the type keeps its own.
  - `material1`–`material4` are the `mesh?` command. Per `GetMeshAreaParameter` it wins over the faction's
    materials for its slot on every area, and on the turrets before their `materialUsage` remap.
  - `sofPatternName` with `custommaterial1`/`custommaterial2` is the `pattern?` command. `None` (any case) is no
    pattern.
  - `resPathInsert` is the `respathinsert?` command: present, it replaces the faction's insert, and `none` clears
    it (`ModifyTextureResPath`); absent, the faction's insert applies. The texture swap is the one factions
    already use (`factionSet`).
- **A pattern is drawn as Carbon's quad shader does** (ccpwgl2 `toDeprecate/shaders/quad/quadv5.js`, which
  records the shipped shader; CEJS `sof/EveSOF.js` `SetupCustomMask`, `trinity/eve/EveCustomMask.js`;
  `sof/EveSOFDataMgr.js` `projectPattern`):
  - Every SKIN pattern in the data is legacy (`sof6` false): `layer1` and `layer2` with a box per hull in
    `projections`. A hull the pattern has no box for wears the SKIN without it (15 type pairs).
  - A hull-space position, its `x` made positive when the box is mirrored, goes through the inverse of the box;
    `y` and `z`, mapped from −1…1 to 0…1, sample the mask's red channel. Turrets take no pattern.
  - Projection type 0 repeats, 1 clamps and 2 is border: no cover outside 0…1. About 1,100 layers use border.
  - Per slot, layer 1 then layer 2 mix the slot's diffuse, fresnel and gloss towards the layer's material by
    cover times `isTargetMtlN` (absent is on). Dust is kept. `materialSource` 0–3 takes that hull slot's
    material, 4 `custommaterial1`, 5 `custommaterial2`.
  - A layer whose own material the set does not name is left out: CCP then falls back to shader defaults the
    build does not have. Six layers in five material sets (2568, 2649, 2770, 3193, 3203) lose one that way.
- **The data is new files and one new key.** `skins.json` gains `paints`, naming `paints/index.<hash>.json` (the
  lists and a file per material set). Each `paints/<set>.<hash>.json` holds only what that SKIN changes: the
  faction's paint, the material overrides, the pattern layers with a projection per hull, and the inserted sets
  with their `.n` and `.s` files. Masks go to `planes/` through the plane converter, shared and content-hashed;
  `convert.py` is untouched so no texture is converted again. Sets that only a SKIN wears are kept out of
  `skins.json`'s `normals` and `surfaces`. A client from before ignores the key and the folder.
- **The viewer** takes `show(..., { skin })`, `ShipView.setSkin(materialSetId | null)` and
  `hologram.skinsFor(typeId)`. A SKIN loads as a whole skin and fades in by the same rules as the first; a newer
  call aborts an older load. An unknown ID wears the type's own paint.
- **Left out:**
  - The SKIN faction's decals and logos, plane and glow tints, effects, point and smart lights, spotlights and fog:
    they stay the type's own faction's. Each is keyed per hull and faction, and the 3,001 new pairs would multiply
    those files and `skins.json`. The sprite lights do take the SKIN faction's colours.
  - Hull areas' `blockedMaterials`, which stop a `mesh?` slot on that area.
  - SOF6 patterns (none in use), pattern blend modes and per-area switches (SOF6 only).
  - Checked against CEJS with the inserted texture served in place of the plain one, since the spike's resource
    probe finds no file and so applies no `resPathInsert` itself.
  - SKINR designs.
