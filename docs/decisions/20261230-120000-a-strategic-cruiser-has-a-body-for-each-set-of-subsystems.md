# Scope decisions — A strategic cruiser has a body for each set of subsystems

_Recorded 2026-12-30. Follows `20261215-130000-strategic-cruisers-take-their-turret-mounts-from-the-subsystems.md`._

- **What the client does:** `CombineSOFHullName` (`evegraphics/utils`) joins the hull names of the four fitted subsystems,
  sorted, into the DNA; with fewer than four it keeps the ship's own hull. The faction, race and material set come from the
  ship. The engine (`EveSOFDNA::GetHullGeometryResPath`) then loads one ready mesh for the set,
  `<ship>_t3_all/<ship>_t3_<abcd>.gr2`, not four parts: 81 for each of the Tengu, Legion, Proteus and Loki. So the build
  makes one hull for each set too, and the joints and the recess shading across the parts are those of the whole ship.
- **From all four subsystems**, moved by the running `next_subsystem` offset: engines, lights, decals, planes, banners,
  mounts, and the mesh areas in the order of the four. **From the Core alone:** the child effects, the shield ellipsoid
  and where a SKIN's pattern sits.
- **The frame is the mesh's box**, with the ratio of size to box of the ships' standard hulls. The Core's ellipsoid is up to 90 m
  off the middle of some bodies, so it is used for the shield only.
- **Additive data:** `ships.json` gains `bodies`, and the `bodies/` folder holds what a body wears. `skins.json` has no row for a
  body, so it does not grow, and an older viewer draws the standard hull as before.
- **The standard hull stays** for no, too few or unknown subsystems, and when a body does not load.
- **A change of body draws in the same WebGL context:** the compiled programs and the sky are kept, everything else is
  freed and made again. A second context would compile every shader again, and phones allow few.
- **Effect files are written per body**, about 90 MB for the 324, most of it the Loki's and Legion's SKIN effects at speed.
  Each has the body's own centre and scale in its vertices. A viewer reads only those of the body and SKIN it draws, so the
  cost is storage. Decal atlases that are the same for several bodies are written once.
- **SKINR:** all four ships are in the client's list of types without custom skins, so a design is still refused.
- **Checked against** CCP's renders for the four standard bodies only. CCP publishes no picture of another set.
