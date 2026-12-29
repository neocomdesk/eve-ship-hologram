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
- **New data only:** `shadedLayers` and `insideLayers` in an effect file. A released viewer reads neither.
- **A mesh under `EveChildModifierBillboard2D` or `EveChildModifierHalo` alone** takes the screen's axes and its
  node's size (`Billboard2D`, `EveChildModifierHalo.cpp`); a halo's size is also scaled by the square of the cosine
  between its Z axis and the eye. `twocolorflare.fx` is drawn from its compiled shader.
- **`childhazespherical.fx` is a ray through a ball** of radius 0.5 in the mesh's own space, from the compiled shader;
  only the far faces are drawn, and no strength (`HazeData.y`) draws nothing. Fog is not applied.
- **`quadglassv5.fx` in an additive area** is the transparent area's pixel shader (the two permutations compile to the
  same code) added rather than blended.
- **`traffic.fx` is flown from its compiled vertex shaders.** Each instance rides one of the curves in `PositionMap`
  (three rows of one float each for x, y and z), a light and, when it is coming this way, its booster. Sprite size and
  fade follow the shader's own distance laws, at the viewer's distance in metres. An effect file's `traffic` list.
