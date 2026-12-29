# Scope decisions — The sun is at full strength

_Recorded 2026-12-29. Replaces "the sun at two thirds strength" of `20261210-171719-the-ring-ship-is-lit-by-the-games.md`._

- **The sun is the scene's 2, 2, 2 with no factor on it.** The two thirds came from ccpwgl2's port of quadV5. The
  client's own `spaceobject/v5/quad/quadv5.fx` pixel shader, disassembled, adds `N.L x sun colour x shadow x
  ((1 - F) x diffuse + pi x specular)` with no such factor, and `EveSpaceScene` hands it `sunDiffuseColor` unscaled.
- **The softening departures stay** (wrap, shadow floor, ambient gain, point light gain).
- **The fitting window stays the reference.** The client's Show Info window has its own scene
  (`skinr_scene_holographic_01a`, black environment, sun from above) and light rig
  (`showinfowindow_lightrig_01a`), and looks brighter and paler. Copying it is not decided.
