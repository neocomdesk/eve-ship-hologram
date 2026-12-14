# Scope decisions — SKIN records are found by name; an unnamed pattern material falls back as Carbon's does

_Recorded 2026-12-14. Replaces the "not listed" and "six layers lose one" bullets of
`20261214-184500-the-ship-wears-ccps-skins.md`._

- **Factions and patterns are found by the record's own `name`.** Carbon keys every SOF record by `m_name`, not
  by its file (CEJS `sof/CjsSofLibraryBuilder.js` header; `EveSOFDataMgr::LoadData` reads the whole catalogue
  from `data.black`, whose string table names `halloween_19_duvolle`, `igc_xx_edencomm` and
  `cny_2026_triglavian`). The build reads the `name` of every file in `factions/` and `patterns/` once (1,192
  files) and looks records up by it. Four files hold a record of another name: `haloween_19_duvolle`,
  `igc_xx_edencom`, `cny_2025_triglavian` (holds `cny_2026_triglavian`) and `goldrush_ore_mat2` (holds
  `goldrush_ore_b_mat2`). So the Duvolle Halloween SKIN is listed and the EDENCOM and Triglavian New Year SKINs
  wear their pattern. No type or material set names the three file names that stop answering.
- **`cosm_gradient_04_2k.png` (pattern `tetrimon_trigalvian`, sets 3690 and 3691) is not in the client.** No
  index of build 3820848 lists it (`resfileindex.txt`, `_Windows`, `_prefetch`); `data.black` names it, and CEJS
  binds `textureResFilePath` as written, so the game cannot load it either. That layer is not drawn; the
  pattern's other layer is. The problem line says so instead of "was not converted".
- **A pattern layer whose material the set does not name is drawn with Carbon's fallback**
  (`EveSOFDNA::GetMeshAreaParameter`): for `PMtl1` the DNA faction's `defaultPatternLayer1MaterialName`, then the
  hull area's own `PMtl*` parameters (no hull has any), then the `quad/quadv5.fx` shader defaults in
  `generic.black`, which carry no value, so `EveSOFDataParameter`'s zero vec4: black and matte. `PMtl2` has no
  faction default outside SOF6. The DNA faction is the SKIN's, or each type's own when the set names none, so a
  set without a faction can differ per hull: those go in a new `pattern.hullMaterials` (`{ hull: [m1, m2] }`,
  null where the layer's own applies). Ten factions name a default today, all Sansha but one
  (`community_2024_soe`); set 2649 on the Phantasm takes `sanshabase_blend_02`.
- **Older clients** read the six layers as before plus a material, so they draw them with the zero material
  (the right look where no faction default applies) and ignore `hullMaterials`.
