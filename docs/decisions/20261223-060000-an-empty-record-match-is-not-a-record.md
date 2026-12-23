# Scope decisions — An empty record match is not a record

_Recorded 2026-12-23. Part of neocom-desk #7540._

- **`parseFirst` passes over a match with nothing after its class id.** It finds a record by scanning for its class id,
  and in five of 677 faction files (`violetremap_minmatar`, `blackfriday_2023_caldari`, `blackfriday_2023_upwell`,
  `holiday_19_gallente`, `orebling`) unrelated bytes read as an empty `EveSOFDataFactionVisibilityGroupSet` ahead of the
  real one. The faction then wore no groups, so its SKINs lost every effect layer and light that is picked by group.
- **All five list `primary` in CCP's file.** With the fix no faction file reads as having no groups.
