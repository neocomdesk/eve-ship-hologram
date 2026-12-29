# Scope decisions — Haze sets draw their glow

_Recorded 2026-12-29._

- **Approved by the owner, for haze sets only.** `20261214-210000` asks before any haze pass; this one is hull geometry from the SOF data, not a post pass, and no other pass is added with it.
- **Ported from CCP.** Items, colour and visibility follow `EveSOF::SetupHazeSets` and `EveHazeSet` (github.com/carbonengine/trinity); the defaults for members a file leaves out (falloff 6, source size 0.2, source brightness 2, haze brightness 1) are `EveSOFData.cpp`'s; the light per pixel is the disassembled high quality `fx/hazespherical.sm_depth` and `skinned_hazespherical.sm_depth` (dx11): a ray through a sphere in the item's box, `min(sourceBrightness × (1 − closest/(sourceSize/2))^(falloff/3) × open share of the source + min(chord^falloff, open), 1) × colour`, saturated and added to the stored picture before the tone curve. `open` is the length of the ray from where it enters the sphere to the surface behind, from eight depth samples around the pixel, and the source's share is that of its `sourceSize` middle part of the chord. The medium quality `sm_hi` shader has no depth term and draws far larger clouds than the game shows; the low quality one draws nothing.
- **Engine influence uses the viewer's booster intensity** (`boosterGain` is the booster set's intensity in `EveShip2`): 0.5 at rest, 2 in warp.
- **Near faces only, no depth test.** The effect culls back faces, so the glow is gone with the camera inside the box. The shader cuts the pixel itself where the sphere starts behind the hull. The samples are not turned per pixel as the game turns them under its temporal filter.
- **Not drawn:** `hazehalfspherical.fx` (no haze set in build 3857798 asks for it), and the scene fog volume the spherical shader also samples.
- **Guessed:** CCP's `Saturate` is not public, so a haze colour is thinned as a plane's is.
- **New keys only:** `haze` and `hazeTints` in `skins.json`, and `haze` in a look file. A released viewer reads none of them. The lights of haze items are unchanged.
- **The soft clouds on the Archon's deck were the viewer's fault, not the haze's:** see
  `20261229-240000-the-light-buffer-holds-display-values.md`. The game draws this haze, faintly: the owner's
  recording shows its teal and amber patches along the deck's edges.
