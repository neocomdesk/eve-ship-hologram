# Scope decisions — Warp toggle for every hull

_Recorded 2026-12-15. Owner request: the app showed the warp button only for hulls with a `warps` clip, so stealth bombers (Hound `mf5_t2a`, Nemesis `gf3_t2`, Purifier `af5_t2`, Manticore `cf6_t2`) had none, yet their engines, fog, lights and turrets still change in warp._

- **`hasWarp(typeId)` is now true for every hull the viewer can draw** (same test as `hasShip`). The old meaning, "the index names a `warps` clip for this hull", is `hasWarpClip(typeId)`.
- **`setWarp` already worked without a clip**: the hull stays still while `warpAt` drives engine flames, boosters, fog, flames, smart-light tint, warp tint and the turret pack. No scene change.
- **Without a clip the ramp is instant** (`warpLength` comes from the clip's `rest>warp` length; none, so 0).
- **No new data.** An older client keeps calling the old `hasWarp` and its own meaning.
- **Checked:** Hound (12034), Nemesis (11377), Purifier (12038), Manticore (12032) at rest vs warp: hull still, engine flames turn blue and lengthen; Rifter (587, has a clip) unchanged.
- **Left out:** a timed ramp for clip-less hulls (no CCP length to read).
