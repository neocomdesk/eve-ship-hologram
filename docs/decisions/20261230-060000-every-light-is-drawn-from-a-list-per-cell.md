# Scope decisions — Every light is drawn, from a list per cell

_Recorded 2026-12-30. Replaces the 64 light cap of `20261215-130000`._

- **What was lost.** The hull shader looped over 64 lights. The Archon has 1,891 and the Nidhoggur 1,259 (strips, bays
  and spots, most with a reach of 0.03 to 0.07 of the hull).
- **How it works** (`src/lightTable.ts`). The hull's box is cut into at most 8,192 near-cubic cells. Each lists the
  lights that reach into it, and a pixel reads only its own cell's list: 13 to 31 lights in most of the largest hulls'
  cells. A cell on the edge reaches outwards without end, so a part that swings out of the box is still lit.
- **One `RGBA32UI` texture** holds the lists, the lights and the light profiles, read with `texelFetch`. Plain WebGL2 has
  it on every device; it needs no float texture filtering, no extension and one of the 16 fragment texture units (the
  hull shader now uses 15). A uniform block would not fit: 16 KB is all a phone must give.
- **The table leaves its unit** after each write and once the hull is drawn. A particle layer with one map still has
  samplers on that unit, and WebGL drops a draw whose plain sampler finds an unsigned texture there.
- **Lists are in the order the lights came,** so the sum is the old one: with the old 64 lights the picture is the same.
- **A light on a moving part** is listed with 0.02 of the hull to spare. Until it strays further only the light rows are
  sent again; then the lists are made again (under 1 ms). A siege change finds the places of both sets once and only
  recolours them. Lights that come and go while playing (muzzle flashes) go in the 64 spare slots past `count` and are
  passed as `write(grid, lights, count)`, which lists again each time.
- **A pulsing light changes its colour only** (`20261230-082000-pulsing-lights-pulse-with-their-lamps.md`), never its
  place or reach, so its cells hold for the whole loop and only the light rows are sent, once a frame. What pulses,
  rides, fades into siege or flashes in one frame is sent together. A hull with no pulsing light, and any hull at
  `animate: false`, sends nothing.
- **An engine's light grows up to four times** in reach at full burn, so it is listed at that reach
  (`MOST_ENGINE_GAIN`).
- **A spot whose cone misses the pixel is skipped** before its highlight is worked out. This is what keeps the
  Archon and Nidhoggur, 216 and 124 spots, at the old frame time.
- **Data: `moreLights`,** a file for each hull and faction with more than 64 lights of a kind or 4 light profiles.
  It holds every light, not only the rest, so nothing has to be joined up; the first 64 cost about 1 KB again. It is a file
  of its own because `skins.json` is loaded for every ship. The old keys stay as they were, so a released viewer draws
  its 64. A viewer that cannot load the file does the same.
- **Not covered.** Lights under a level of 1 are still left out, as are the kinds the build cannot read. The engine
  drops lights under 7 pixels across; the viewer draws them.
- **Tried and dropped:** 4,096 and 16,384 cells (within 10% in the hull pass; the last took twice as long to list), and one
  cell holding all lights, which took the Archon from 7 to about 90 ms a frame.
