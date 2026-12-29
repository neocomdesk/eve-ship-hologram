# Scope decisions — Haze sets draw their glow

_Recorded 2026-12-29._

- **Approved by the owner, for haze sets only.** `20261214-210000` asks before any haze pass; this one is hull geometry from the SOF data, not a post pass, and no other pass is added with it.
- **Ported from CCP.** Items, colour and visibility follow `EveSOF::SetupHazeSets` and `EveHazeSet` (github.com/carbonengine/trinity); the defaults for members a file leaves out (falloff 6, source size 0.2, source brightness 2, haze brightness 1) are `EveSOFData.cpp`'s; the light per pixel is the disassembled `fx/hazespherical.fx` and `fx/skinned_hazespherical.fx` (`sm_hi`, dx11): a ray through a sphere in the item's box, `min(sourceBrightness × (1 − closest/(sourceSize/2))^(falloff/3) + chord^falloff, 1) × colour`, saturated and added to the scene's light before the tone curve.
- **Engine influence uses the viewer's booster intensity** (`boosterGain` is the booster set's intensity in `EveShip2`): 0.5 at rest, 2 in warp.
- **Near faces only, tested against the hull's depth.** The effect culls back faces, so the glow is cut where the box's near face is behind the hull, and is gone with the camera inside the box.
- **Not drawn:** `hazehalfspherical.fx` (no haze set in build 3857798 asks for it), and the scene fog volume the spherical shader also samples.
- **Guessed:** CCP's `Saturate` is not public, so a haze colour is thinned as a plane's is.
- **New keys only:** `haze` and `hazeTints` in `skins.json`, and `haze` in a look file. A released viewer reads none of them. The lights of haze items are unchanged.
