# Scope decisions — The mask fog is weighted by its opacity (neocom-desk #7503)

_Recorded 2026-12-15._

- **`maskShaders` multiplies its light by `opacity` (texture alpha times tint alpha).** It used `colours[7].y * (opacity - 1) + 1`, which for the Perseverance's centre fire (`colours[7].y` 0) ignored alpha and drew the raw RGB of the fire and shape textures. The texture RGB is not zero under zero alpha, so the fire drew as a large white cloud round the vent disc. The game shows a faint blue wisp.
- **Seen in:** the owner's screenshots of `orede1_t2c` on dev, reproduced in Windows Chrome (ANGLE D3D11). Weighted by opacity the cloud becomes a thin blue rim round the vent.
- **Not checked:** the other hulls that draw `2layerdynmaskv2.fx` flames (for example the Mackinaw's centre fire) were not compared against the game. They are softer too. What `colours[7].y` means in CCP's shader is not decoded.
