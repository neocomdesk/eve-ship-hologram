# Scope decisions — The dirt level is the game's, from just cleaned to its limit

_Recorded 2026-12-30._

- **The dirt map times its noise is divided by `1 - level`,** as in the client's hull, decal and turret pixel shaders
  (build 3857798), where the level is `Shipdata.z`. Everything the skin program draws follows one level: hull,
  decals, fitted turrets and opaque child meshes, which copy the ship's own in the engine.
- **The default stays 0.** It is the engine's default (`EVE_SPACEOBJECT_DIRT_LEVEL_DEFAULT`), and the fitting window
  sets no other. Show Info and the SKINR previews set -1.5, which is cleaner than ours.
- **The range is -2 to 0.7.** In space and in the hangar the client takes `0.7 - 1 / (weeks^0.65 + 1 / 2.7)`, with the
  weeks since the ship was last cleaned: -2 at once, 0 after about a week, and 0.7 as the limit it nears. So the
  cleanest ship still shows a third of its dirt map, and 0.7 shows 3.3 times it.
- **No new data.** The dirt map is already in each part's surface texture, and the dust noise and colours are already
  loaded, since level 0 draws them.
- **`hasDirt` is false for `wd1_t1`,** the mobile warp disruptors: of 314 dirt maps read it alone is black. The build
  does not say so, hence the name in the source.
- **The see-through glass of some effects takes no dirt,** at any level. The game's `quadglassv5` does; the viewer's
  glass never read a dirt map.
