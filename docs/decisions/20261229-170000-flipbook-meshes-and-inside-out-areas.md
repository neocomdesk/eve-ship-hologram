# Flipbook meshes and inside-out areas

_Recorded 2026-12-29. Read from the compiled `motionvectorramp.sm_hi` on CCP's CDN and `carbonengine/trinity`._

- **`motionvectorramp.fx` on a child mesh is drawn,** with its interpolation, diffuse map count, colour map and mask
  options. `TEXTURE_TRANSFORM` is refused; no file has it. The flipbook and ramp are sRGB and decoded, and the
  shader's last step encodes its light again. The per-frame gamma it raises the light to is taken as 1.
- **Blend.** An additive area adds its light whatever its alpha (`RM_ALPHA_ADDITIVE` is `ONE, ONE`, both faces); a
  transparent one is `SRCALPHA, INVSRCALPHA`.
- **Clock.** A looping curve on `CurrentTime` or `FresnelFactors.y` is kept as `clock` or `flash` (rows of seconds
  and value). Curves on `Colors`, `AtlasInfo` and the texture transforms are held at rest.
- **A reversed area in an unmirrored frame is drawn with the other face** (`Tr2MeshBase`: the reversed index buffer
  is taken when `reversed` differs from the frame's mirroring).
- **New data only:** `motionLayers` and `insideLayers` in an effect file. A released viewer reads neither.
