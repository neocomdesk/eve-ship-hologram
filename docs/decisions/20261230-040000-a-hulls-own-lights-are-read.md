# Scope decisions — A hull's own lights are read

_Recorded 2026-12-30._

- **What was missing.** `lightSets` on a hull (`EveSOFDataHullLightSet`) holds point, spot and textured lights that
  belong to no sprite, haze or plane. `SetupLights` in the engine builds them on every hull, not only SOF6 ones. The
  pipeline did not read them. 36 of the hulls we build hold 736 of them, all real.
- **Which a normal ship shows** (group `primary`): Hel 38, Nyx 12, Luxury Yacht 6, Revenant 4, Wyvern 4, Astrahus 32,
  Fortizar 16, the cyno jammer 160, the Mercenary Den 16 and three plinths 5 each. The rest belong to event skins'
  groups.
- **How.** The colour is the faction's (`lightColor`, Primary by default) times `brightness` (0 by default) times the
  reach. Angles are half cones in degrees. They join the lists the other lights already use, so there is no new key
  and a released viewer draws them. A light on a moving bone rides it.
- **Left out:** the three textured lights, which show a video. The build notes them.
