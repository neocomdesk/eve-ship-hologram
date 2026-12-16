# Scope decisions — The mask fog is weighted by its texture alpha (neocom-desk #7525)

_Recorded 2026-12-16. Replaces `20261215-230000-the-mask-fog-is-weighted-by-its-opacity.md` (weighted by texture alpha times tint alpha)._

- **`maskShaders` is `rgb × colour × texel.a`.** `texel.a` is the product of the three flame textures' alpha; the tint's alpha (`Color` and `SpriteColor` `w`) is no longer in the light, only in the blend alpha (`opacity × SpriteFactors.z`). This is a deliberate step away from CCP's `lerp(1, a, SpriteFactors.x)`, chosen by comparing renders with in-game frames.
- **Why neither earlier version was right.** Weighting by `texel.a × tint.a` (v0.1.28) dimmed the Mackinaw's centre fire to nothing, because its `SpriteColor.w` is 0.2. The unweighted raw colour (v0.1.27, CCP's formula with `SpriteFactors.x` 0) drew the Perseverance's second mask (white `Color2` × `SpriteColor` `(0.43, 0.65, 0.81, 1.5)`) as a thick cloud round the small disc. Texture alpha alone keeps the Mackinaw's haze and thins the soft edges of the Perseverance's cloud to wisps.
- **Checked in Windows Chrome (ANGLE D3D11), same camera.** The Perseverance's disc haze is from mask 1 (rendering it alone, with the other masks and the motion-vector draws removed, shows the whole cloud). The Mackinaw (22548) haze is back; the Perseverance (91174) disc fog is close to v0.1.28's.
- **Open.** The Perseverance's front and back glows were not compared with the game. `colours[7].y` (`SpriteFactors.x`) is uploaded and unread again; the two draws with -0.2 get no lighten effect.
