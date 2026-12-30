# Scope decisions — Point lights fall off and reflect as the game's do

_Recorded 2026-12-29. Replaces the tuned falloff, gain and ceiling of `20261211-124108-…` and `20261211-180650-…`._

- **The light is the engine's.** `Tr2LightManager::AddLight` hands the shader `colour × brightness` (times the
  radius where `scaleBrightness` is set, which is the number the files already hold), and the disassembled
  `quadv5.fx` pixel shader falls it off as `1 / d − 1 / radius`, both in metres with 0.001 added and held to
  1000, times `N·L`, the spot cone and the light profile.
- **It reflects as the sun does**: `(1 − F) × diffuse + π × specular`, the dust layer on its own roughness, and
  the shader's horizon term on the vertex normal. No gain, no `1 / π` and no ceiling are applied.
- **Left out:** the inner radius (`1 − min(inner / d, 0.8)`, and a wider highlight). The files do hold it
  (`innerScaleMultiplier` 1 by default, `innerRadius` on effect lights), so hull lights are up to five times too
  bright close to their source; only the haze lights of `20261229-290000` allow for it. Also left out: the fade and cut of lights under
  7 pixels, and point light shadows.
- **Not revisited:** the five capital hulls still get no point lights (`POINT_LIGHTS_OFF`). They were switched
  off because the game's falloff was unknown; turning them on needs a build and a look.
