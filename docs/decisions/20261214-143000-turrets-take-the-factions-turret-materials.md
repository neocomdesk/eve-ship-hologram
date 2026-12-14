# Scope decisions — Turrets take the faction's turret materials

_Recorded 2026-12-14. Replaces part of the paint bullet of `20261214-090000-the-ring-ship-draws-the-fits-turrets.md`._

- **A turret's material slot `MtlN` takes the hull's `Primary` material that the faction's `materialUsageMtlN`
  names**, as CCP's SOF paints a turret set: the slot index goes through the faction's `materialUsageList`, then
  the material is looked up in the generic `turretAreaType`'s area (CEJS `sof/EveSOF.js`
  `findTurretFactionParameter`, Trinity `EveSOF.cpp` 4201-4254; the list's defaults are 0, 1, 2, 3,
  `EveSOFDataMgr.js` `materialUsageMtl1`-`4`). `generic.black` sets no `turretAreaType`, so it is `Primary`
  (type 0), the area the turrets already took.
- In build 3820848, 31 of the 77 factions ships wear name a usage that is not the identity, the empire bases
  among them: `gallentebase` `[1, 0, 2, 3]` (a turret's `Mtl1` is the hull's `Mtl2` and back), `amarrbase`
  `[2, 1, 0, 3]`, `sanshabase` `[1, 3, 2, 3]`. `caldaribase`, `minmatarbase` and `prospecting` keep their order.
- **The usage members are read from the faction file's own object**: `materialUsageMtl1` to `4`, each a name and
  a `uint` from 0 to 3, taken only where the next member is another usage, a `defaultPattern…` member or the
  object's end. All 359 faction files that name a usage are read.
- **The data is one new key**: `turretUsage` on a faction in `skins.json`, four slot indexes, written only when
  it is not `[0, 1, 2, 3]`. A client from before ignores it and paints turrets in the hull's order; a client with
  a build from before finds none and does the same.
- **Left out:** the turret set's own constants for a parameter the faction does not name (every turret takes all
  four slots from the hull's area), and glow colours on turrets.
