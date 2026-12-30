# Scope decisions — The roughness map scales only the gloss

_Recorded 2026-12-30._

- **A material's base reflectivity (its fresnel colour) is used as published.** The viewer multiplied it by the
  roughness map as well as the gloss. In the client's `quadv5` pixel shader (build 3857798, dx11 `sm_depth`,
  disassembled) the map's value is read three times: for the gloss, for the gloss under paint, and for the dust's
  gloss. The detail, heat, sails, glass, environment, instanced and wreck hull shaders do the same. `quadoilv5` also
  scales its oil film by it, which is a term of its own.
- **It shows little.** Over 12 hulls from two sides the mean luma went from 54.8 to 55.6 of 255 and the near-black
  share from 9.8% to 9.4%. The Rifter gains most (median 19 to 22). Clipping did not change.
