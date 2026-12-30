# Scope decisions — The sun is at full strength

_Recorded 2026-12-29. Replaces "the sun at two thirds strength" of `20261210-171719-the-ring-ship-is-lit-by-the-games.md`._

- **The sun is the scene's 2, 2, 2 with no factor on it.** The two thirds came from ccpwgl2's port of quadV5. The
  client's own `spaceobject/v5/quad/quadv5.fx` pixel shader, disassembled, adds `N.L x sun colour x shadow x
  ((1 - F) x diffuse + pi x specular)` with no such factor, and `EveSpaceScene` hands it `sunDiffuseColor` unscaled.
- **The softening departures stay** (wrap, shadow floor, ambient gain, point light gain).
- **The fitting window stays the reference; the client's Show Info lighting was built and not taken.** Show Info
  uses `skinr_scene_holographic_01a` (a white sun of 2 from above, no ambient light, no tone curve), four grey lamps
  (`showinfowindow_lightrig_01a`) and a reflection of the faction's universe sky
  (`showinfo_background_<race>_01a`), which is not black. Lit that way, the viewer's Nidhoggur came clearly closer to
  the game's Show Info footage. The Archon's median colour was about as far off as before, now too bright, and the
  Vedmak's was further off than with its olive paint. Of 12 other ships, all had more near-black area seen from
  slightly below (a Gila 73%, from 10%), and 17% of a lit Astero clipped to white, from 0.1%. Taking out the
  viewer's roughness safeguard and baked occlusion did not change that. The Vedmak's green underside reflections
  stayed darker than the game's, and the cause is not found.
