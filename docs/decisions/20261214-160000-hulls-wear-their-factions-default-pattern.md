# Scope decisions — Hulls wear their faction's default pattern

_Recorded 2026-12-14._

- **A hull that places a default pattern, worn by a faction that has one, draws it**, as CCP's SOF does with no
  SKIN applied: the hull's `defaultPattern.transformLayer1` places a box, the faction's `defaultPattern` layer
  names the mask and the material slots it replaces, and `defaultPatternLayer1MaterialName` names the material
  (CEJS `sof/EveSOFDNA.js` `GetPatternApplicationData`, `sof/EveSOF.js` `SetupCustomMask`,
  `trinity/eve/EveCustomMask.js` `FillPerObjectData`; Trinity `EveCustomMask.cpp`). Only layer 1: with no SKIN,
  `GetPatternProjectionData` refuses any later layer.
- **The mask is projected as the shipped quad shader does**: the hull-space position, with `x` made positive when
  the box is mirrored, goes through the inverse of the box's placement; its `y` and `z`, mapped from −1…1 to 0…1,
  are the mask's coordinates (ccpwgl2 `picking/shaders/quadPickingV5.js`, which records the compiled shader's
  vertex stage). Projection type 1 clamps to the edge, anything else repeats. The mask's red channel times the
  layer's `isTargetMtlN` (absent is on) replaces slot N's diffuse, fresnel and gloss with the pattern material's
  (`materialSource` 4); a source of 0 to 3 takes that hull slot instead. Dust is kept.
- In build 3820848 that is the Sansha hulls: `sanshabase` and its variants put `res:/texture/projection/gradient.dds`
  over `Mtl3` with `sanshabase_blend_02`, a near-black blue-grey, so the green `Mtl3` the Succubus, Nightmare,
  Phantasm, Revenant and Immolator showed turns dark over most of the hull. CCP's own type renders
  (`images.evetech.net/types/<id>/render`) show these hulls dark. CEJS at the pinned commit builds no custom mask
  for them and still draws them green.
- **Turrets take no pattern**: CCP projects the hull's mask in the hull's space only.
- **The data is new keys only**: `patterns.<hull>` in `skins.json`, nine numbers (the two projection rows of four,
  then 1 for a mirrored box), and `pattern` on a faction, `{ mask, clamp, targets, material }` (or `slot` in place
  of `material`), its `mask` a file in `planes/`. The hull's own `defaultPattern` is now read by the `.black`
  schema (`EveSOFDataPatternPerHull`, `EveSOFDataPatternTransform`). A client from before ignores both keys and
  draws the hull without its pattern.
- **Left out:** SKINs and their patterns (no SKIN picker), layer 2, the pattern blend modes, a pattern's
  per-area switches (all areas take it), and `tournament-xiii`, whose layer the reader
  cannot parse.
