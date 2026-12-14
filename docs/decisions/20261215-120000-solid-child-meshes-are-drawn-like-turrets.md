# Scope decisions — Solid child meshes are drawn like turrets

_Recorded 2026-12-15. Part of neocom-desk #7482, the `opaqueAreas` item. Follows `20261214-090000-the-ring-ship-draws-the-fits-turrets.md`._

- **What they are.** An `EveChildMesh` in a child effect file whose mesh has `opaqueAreas` with the quad shader
  (`quadv5.fx`, `unpacked_quadv5.fx`) and `SOT_OPAQUE`: CEJS draws them with the ship's own material pipeline
  (`Tr2MeshArea` in an opaque batch). The survey over every hull's child files finds 47 areas on 36 hulls: most are the
  `spawnturrets` / `spawnlogo` meshes (dreadnoughts, carriers, titans, titan-sized ore ships, faux hulls), the rest are
  event skin parts (`yc125`, `mabebu`, `goldrush`, capsuleer day, saint patrick's) and the Naglfar's reactor tube.
  Two more areas on the Archon are the `ubershader` darkener, hidden by its node (`display` false), and stay out.
- **They reuse the turret path.** The build reads each mesh as a turret model is read (`readMesh`, `packHull`, the area's
  `AlbedoMap`... textures as a `sets/` entry) and places it with the child's world matrix, by the same walk as the effect
  layers (`effectDraws`), including the moving part it rides. The client draws them with a second turret layer: the
  skin shader's mounted path, the hull's shadow and the hull's materials picked per pixel by the mesh's own
  MaterialMap. One model is one file however many hulls and factions use it.
- **The data is new files and keys only**: `opaqueParts.<hull>.<faction>` in `skins.json` and in a SKIN's look, each
  naming `turrets/opaque-<hash>.json`; meshes as `.hull` files in `turrets/`, paint in `sets/`. Identical lists share a
  file. Every existing file and key stays as it was; a client from before ignores them and draws the hull as it did.
- **Shown with the faction or the SKIN that wears the group.** The same visibility groups decide as for lights and effect
  layers (`pickEffects`), so an event skin's mesh shows only on that skin.
- **Left out.** The mesh's own `Mtl1`–`Mtl4` colours and `GeneralData`: it wears the hull's materials as turrets do (the
  spawn meshes' own are plain greys). Its recess shading, decals and pattern. The sweep when a skin changes: the meshes
  change at once. The mesh's skinned animation (`Tr2MeshArea` bones): it is drawn at its bind pose. A solid area on
  another shader or not `SOT_OPAQUE` is still named in the build's problems. Not checked against the game client: on
  most hulls the meshes sit inside or on the hull, so the captures differ by a few pixels (Archon dome emblem,
  Megathron YC125 back pattern).
