# Scope decisions — Effects and smart lights past the caps go to `moreEffects`

_Recorded 2026-12-14. Part of neocom-desk #7482, item 2._

- **An effect set that would take a hull past its 4,096 effect vertices, and the smart lights past the 96 flares
  and 24 beams, are no longer left out.** They are written to a new file per hull and faction,
  `effects/more-<hull>.<hash>.json`, named in `skins.json` under the new key `moreEffects`
  (`"<hull>__<faction>"` → file name). The file is a list of effect sets shaped like an `effectSets` file; the smart
  lights past the caps are one more set with `group: "smart"`, flares and beams as in `smartLights`.
- **The new caps:** the more sets carry up to 28,672 vertices (`MORE_VERTEX_CAP`, so a hull may carry 32,768 in
  all), and up to 416 more flares and 72 more beams (`SMART_FLARE_MORE`, `SMART_BEAM_MORE`; 512 and 96 in all).
  The largest single set in the sample is 17,719 vertices (`uwi01_t2a`); the most smart lights past the old caps
  were the Archon's (`aca2_t1`, 214 flares and 64 beams). What still passes is left out with a build line, the
  dimmest flares and the shortest beams first, as before.
- **The client indexes its effect meshes with 32 bits** (`Uint32Array`, `UNSIGNED_INT`, core in WebGL 2). With
  16 bits the joined buffer of every set wrapped silently past 65,536 vertices.
- **Phone cost.** Flares are one instanced draw (vertex attributes, no uniforms), a beam or effect layer one draw
  with the uniforms every layer already sends, so `MAX_VERTEX_UNIFORM_VECTORS` and uniform-block limits are not
  touched. Measured on the Archon (23757), M3 Pro under a full build's load, median of about 700 frames while
  turning, CPU+GPU per frame (a 1-pixel `readPixels` closes each frame): 11.2–11.3 ms before, 11.3–11.4 ms after.
  Vertex memory for the most a hull may carry is 1 MB (32 bytes a vertex).
- **Older clients:** `effectSets` and `smartLights` are exactly as they were (the same caps fill them in the same
  order), and an older client does not read `moreEffects`, so it draws what it drew. The key also rides in a SKIN's
  look (`byKey`), like `effectSets`.
- **Checked** against CEJS renders of the same hulls: Khizriel (`angbc2_t1`, 78369) gains its reactor set (9,299
  vertices), Squall (`uwi01_t1`, 81008) its 11,893-vertex set and 24 more beams, Archon (`aca2_t1`, 23757) 214
  flares and 64 beams.
- **Left out:** a set that passes even the new cap; the Rifter's 4,726-vertex line in older build logs was a set
  with no drawable layer (now skipped without a line).
