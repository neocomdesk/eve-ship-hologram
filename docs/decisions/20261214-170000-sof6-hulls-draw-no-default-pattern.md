# Scope decisions — SOF6 hulls draw no default pattern

_Recorded 2026-12-14._

- **No default pattern is drawn, because the game draws none on these hulls.** With no SKIN, Carbon takes a hull's
  pattern from one of two paths (CEJS `sof/EveSOFDNA.js` `GetPatternApplicationData`, `GetPatternLayerCount`):
  - a legacy hull uses its own `defaultPattern.transformLayer1` with the faction's `defaultPattern` layer;
  - a hull marked `sof6` uses only the pattern the faction names in `defaultPatternName`
    (`GetFactionalPatternApplicationData`).
- **What the data holds (build 3820848):**
  - 16 hull files carry `transformLayer1`. All 14 Sansha ship, wreck and hologram hulls among them are `sof6`.
    The two legacy ones are `sbs1_t1` and `sbs2_t1`.
  - No faction file names a `defaultPatternName`.
  - CEJS confirms it for `sf1_t1:sanshabase:sansha`: `UsingSof6()` is true and the application is null. Its
    Succubus has no custom mask and shows its green `Mtl3`, as ours does.
- **The pattern path was built, then taken out.** Projecting `sanshabase`'s gradient over `Mtl3` with
  `sanshabase_blend_02` turned the Succubus and Nightmare nearly black. That matches CCP's type renders on
  `images.evetech.net`, but those predate SOF6 and are not the current client.
- **If it is wanted later**, these notes still hold:
  - The legacy layer is `EveSOFDataPatternLayer`. Its `projectionTypeU/V` value 1 means clamp, `materialSource` 4
    means the layer's own material, and an absent `isTargetMtlN` counts as true.
  - The projection is the inverse of the box placement, y and z only, mapped from -1..1 to 0..1. On a mirrored
    box, x is made positive first (ccpwgl2 `picking/shaders/quadPickingV5.js`).
  - The mask's red channel times the targets replaces each slot's diffuse, fresnel and gloss (ccpwgl2
    `toDeprecate/shaders/quad/quadv5.js`).
- **Left out:** SKIN patterns, which need a SKIN picker.
