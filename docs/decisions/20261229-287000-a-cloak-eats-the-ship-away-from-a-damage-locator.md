# Scope decisions — A cloak eats the ship away from a damage locator

_Recorded 2026-12-30._

- **The look is the client's own file for each device:** `effects.Cloak` (graphic 21040, `cloaking`), `CloakingPrototype`
  (21030, `cloaking_triangle`) and `CloakingCovertOps` (21015, `cloaking_pentagon`), picked by dogma effect 607, 5945 or 980.
  Each is an `EveMeshOverlayEffect`: three `fxtransitionv5` layers, two `fxcloakv5` and one `fxcloakdistortionv5`. The three
  shaders are ported from their compiled form.
- **The file's curves drive the ship** as they do in the engine: `clipSphereFactor` grows a sphere that cuts the hull, its decals
  and its turrets (`EveSpaceObject2::PrepareShaderData` gives its radius), and `activationStrength` dims the lights, planes,
  banners and glow. Effect children and engines go when it falls to a half (`EveMobile::DisplayChildren`). Turrets hold fire
  while anything is cut (`EveTurretSet`).
- **The sphere starts at a random damage locator**, as the client picks it. The build keeps up to eight a hull.
- **The pilot's own view.** Other players see no shimmer and no bent background: the client removes those layers from any ship
  but your own. The viewer shows what the pilot sees, since otherwise a cloaked ship is an empty picture.
- **Missiles already in flight fly on.** In the client a missile is a ball of its own (`missile.py`), which reads nothing of
  the ship's cloak, and `CloakBall` (`michelle.py`) removes the cloaked ship's ball alone, for others. So they stay in
  sight, unlike in warp, where the ship leaves them behind.
- **Uncloaking plays back from where it was**, six seconds at most, as `effects.Uncloak` does.
- **Ours: switching on again half way back** goes on from there. The client starts over with a jump.
- **Ours: shield and armour looks and command bursts dim with the lights.** In the game few of these can run cloaked at all.
- **Ours: no animation** shows the ship cloaked, or not, at once. A `compact` view skips the bent background, as it does heat haze.
- **24 bit colour and volume textures** are now read for effects too, which these files use.
