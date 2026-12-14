# Scope decisions — Lights on parts that move only in warp ride them

_Recorded 2026-12-15. Part of neocom-desk #7491 (library fix). Follows `20261214-233000-lights-and-effects-ride-their-moving-part.md`._

- **Cause.** A bone's state (`still` / `posed` / `moving`, `bindingStates`) was worked out from the idle and stance
  clips only. A wing that moves only in the warp clips (Caracal Navy Issue `cc3_t1`) read as `still`, so the lamps,
  smart lights and effects on it were never bound to its part and stayed at the rest place in warp.
- **Fix.** `bindingStates` takes the warp clips too (`warps`). The light, smart light and effect readers use these
  warp-aware states (`found.boneStates`); planes keep the idle states (`idleStates` in `pipeline/hull.mjs`), so
  `planes` are unchanged.
- **A bone index that is negative as an int32 is no bone.** `EveChildModifierAttachToBone.boneIndex` is an int32
  (CEJS `EveChildModifierAttachToBone.js`: below 0 leaves the transform alone). The build read it unsigned and
  treated `0x80000000` as a bone, so a light under it was skipped as "on a part that turns" (the Rifter's lamp).
  `boned` now means `<= 0x7fffffff`.
- **`EveChildModifierSRT` is a fixed transform, not a turning part** (CEJS `EveChildModifierSRT.js`: scale, rotation,
  translation ahead of the node's own). `localOf` folds it into the node's frame for lamps, smart lights and
  effects, and `ridden` no longer counts it, so these are placed instead of skipped. Other modifiers still skip.
- **Data.** No new key or file. `riderSets` and its files now exist for more hulls (61 of the 160 hulls with moves,
  spins or warps and no riders in the 0121 build); `pointLights`, `spotLights`, `smartLights` of hulls with an SRT
  or sentinel node gain the lights that were skipped. An older client ignores `riderSets` and draws what it drew.
  `riderSets`, the `effects/riders-*` files, and those three light keys need the full rebuild and upload.
- **Left out:** nodes placed off the ship's frame on a moving part (`cc1_t2a`, `orecs2_t1`, `tgf01_t1`, `tgc01_t1`,
  `tgde01_t1`, `uwc01_t1`), `cca1_t1` smart lights on bones, riders past the 32-light cap (`aca2_t2`, `orecs2_t1`).
