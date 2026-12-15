# Scope decisions — Point lights cap at 64, and a hull without warp clips ramps over 2.5 s

_Recorded 2026-12-15._

- **`MAX_POINT_LIGHTS` is 64, was 32.** Riders (lights on moving parts) on `aca2_t2` and `orecs2_t1` went past 32 and the dimmest were dropped. The lights are one std140 block (`PointLights`): 64 x 4 vec4 plus profiles is about 4.6 KB, far under the 16 KB minimum and D3D11's 64 KB constant buffer. The shader loop breaks at `pointCount`, so hulls with few lights pay nothing.
- **A hull with no warp clips ramps the warp mix over 2.5 s** (the game's cross-fade), where it switched at once. A hull with clips still uses its `rest>warp` / `warp>rest` length. Not animated stays instant.
