# Scope decisions — A SKIN change sweeps from the old paint to the new

_Recorded 2026-12-14._

- **`setSkin` on a ship that already wears a skin never shows the hologram again.** The old paint stays drawn
  while the new SKIN's files load; when they are in, the reveal's own sweep runs with the old paint underneath
  in place of the hologram. Same API; the app changes nothing.
- **How it is drawn:** the scene keeps two paint looks, the new and the one before. Each holds what the skin
  shader reads (textures, colours, decals and their block, recess shading, pattern, point lights). The new look
  draws below the sweep front as on a reveal; the old one draws above it, with the same per-block hash, so the
  two split every pixel. The old pass has no scan edge or rim. The hull hologram, the nebula and the grid stay
  as they are. Turrets draw in the paint pass, so they sweep with the hull. The old look is freed when the
  sweep ends.
- **Lights and glows** (sprite lights, cones, spotlights, glow decals, planes, effects) are one set each, not
  doubled: they swap at the sweep's halfway point. When the two skins' sets differ they dim to nothing at
  halfway and come back with the new colours; when they are the same they stay lit. Engines, boosters and fog
  swap at halfway without dimming (no SKIN changes them). Only the time `lights.set` is called moved; the light
  layers are untouched.
- **A newer `setSkin` during a load or sweep** aborts the older load (as before). During a sweep it continues
  from what is on screen: before halfway the incoming paint is replaced and the front carries on; from halfway
  the incoming paint becomes the one underneath and the sweep starts again. Either way at most half the hull
  changes at once. During the first reveal the newer skin carries the reveal on.
- **`animate: false`** swaps at once, from the hologram or from a skin.
- **Left out:** a true crossfade of the light layers (it would need a second instance of every layer and their
  programs).
- **Two styles, chosen with `skinTransition`.** `'blocks'` (default) is the sweep above. `'line'` drops the
  per-block grain on a SKIN change and measures the front over the hull's own height. It was added because
  the blocks, on a flat hull, can read as textures failing to load; the default keeps the look as it was.
