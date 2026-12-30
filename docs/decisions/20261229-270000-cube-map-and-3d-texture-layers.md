# Scope decisions — Cube map and 3D texture effect layers are drawn

_Recorded 2026-12-29. Read from the disassembled dx11 `ubershadercube.sm_depth` and `specialfx/fx3dv5.sm_depth`
(the pixel shaders are those of `.sm_hi`)._

- **`ubershadercube.fx`:** the two maps times the mask, its colour scaled by `ScaleAlongNormal`, is added to the world
  normal; the view's forward axis reflected about that reads `MainCubeMap`, times `DiffuseColor`. Alpha is the three
  maps' alphas times `DiffuseColor.a`. There is no edge factor.
- **`fx3dv5.fx`:** red of `LayerAllMap` at one place times green at another, both `position x Layer.x + Layer.yzw`
  plus the scroll, gives a density. `LayerMaskMap` is read by the mesh uv (`UV_MASK_TYPE`) or by the distance from
  `Layer3Center`, the default. The light is `mask.rgb x density x BaseColor + mask.a x FxColor`, times the edge factor.
  `LAYER_SCALE` and `ALWAYS_ON` compile to the same code.
- **A volume past 8192 rows as a strip of slices is shipped at its next mip level** (a 128 cube as 64), which keeps the
  strip inside what phones and WebP take.
- **New data only:** `cubeLayers` and `volumeLayers` in an effect set. A released viewer reads neither.
- **Fog is not applied.** Distortion areas drawn by `fx3dv5.fx` stay left out.
