# Scope decisions — A SKIN wears its own faction's logos, tints and lights

_Recorded 2026-12-14. Replaces the first "Left out" bullet of `20261214-184500-the-ship-wears-ccps-skins.md`._

- **A SKIN that names a faction wears that faction's look, not only its paint.** Carbon builds the whole ship
  from the DNA's faction, and a material set's `sofFactionName` replaces it (ccpwgl2
  `TnySkinApiProvider.js` `BuildSkinDna`; CEJS `sof/EveSOFDNA.js`): decals and logos, plane and glow tints,
  effects, point and smart lights and spotlights all follow it. The Quafe Megathron (set 3) wears the Quafe
  logo, not the Federation emblem.
- **Built by the same pickers.** The build reads each SKIN faction's logos, colours, planes, spotlights and
  groups as it does a ship faction's, and runs `pickDecals`, `planeEntries` (planes and glow decals),
  `pickEffects`, `pickSmartLights`, `pickPointLights` and `pickSpotlights` over the ship pairs plus every
  SKIN-only `[hull, SKIN faction]` pair. A SKIN pair whose decals pick the same as a ship pair of the hull reuses
  that atlas instead of making its own.
- **The data stays out of `skins.json`.** The SKIN-only pairs are taken back out of the index's keys and go in
  each paint file under `looks`, per `<hull>__<type faction>` like `parts`, holding only the keys whose value
  differs from the type's own (`null` for none). `skins.json` is byte-for-byte what it was (checked on gb2_t1
  against a build from main). Decal atlases go to `decals/`, effect and spotlight files to `effects/`: no new
  folder.
- **The viewer** reads a key from the worn paint's `looks` when it is there and from the index otherwise; only
  the lookup changed, not the light, effect or bone layers.
- **Cost:** on gb2_t1 (31 SKINs) the paint files grew from 122 KB to 234 KB and `decals/` from 104 KB to
  1.2 MB (20 SKIN faction atlases). Loaded only for the SKIN worn.
- **Older clients** never read `looks` and wear the type faction's look, as before. A newer client with older
  data finds no `looks` and does the same.
- **Left out:** fog and flames stay the type's faction's (they are keyed by the effect file's own groups, a
  separate path). The light colours of the sprite lights already followed the SKIN faction.
