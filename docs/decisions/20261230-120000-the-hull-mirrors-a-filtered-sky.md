# Scope decisions — The hull mirrors a filtered sky, the one it stands in

_Recorded 2026-12-30. Owner report on the Stratios in the Friendship League SKIN: the shine looks distorted beside the
game's Show Info. Replaces "the hull takes its normal tilt as baked" (20261214-120000)._

- **The tilt was doubled.** The client's `quadv5` turns a normal by `N + T x + B y` with the normal map's own `x` and
  `y`, 127 being flat. The bake doubles both around 128 (`BEVEL_GAIN`) to restore the bevel peaks its blur lowers, and
  that also doubled every broad curve. Against the client's own maps, averaged over 8 texels, the tilt was 7 to 15
  degrees off (nine hulls, root mean square). The shader now takes the gain back off and leaves it only on what the
  blur took, the difference from the next mip: 1 to 3 degrees off. That difference is dropped once the map is drawn
  smaller than its texels. Baking the client's map unchanged would be exact; it needs a change in `convert.py`.
- **The mirror was too sharp.** The client filters the sky for each roughness (`Tr2ReflectionProbe`,
  `ReflectionFilterActivision128`: a 256 cube of 8 levels, in linear light) and reads level
  `7 (1 - log2(2 / r^8 - 1) / 28)`. The viewer read plain mips of the backdrop in display values. At a roughness of
  0.32 the client gathers half its light from within 11 degrees; the viewer's texel was under 3 degrees wide.
  `mirrorSky.ts` filters the sky once on the GPU when it changes. Its levels match a separate computation from the
  client's file to 0.014 in the mean.
- **The client's horizon and roughness.** A mirror direction that dips under the surface fades out as in `quadv5`, and
  the viewer's extra 0.06 of roughness a mip is gone.
- **Every background is mirrored, and is the fill light.** The client's probe renders the scene's own background, so
  the same faces are drawn and filtered and a race sky needs no further file. The mirror fades with the backdrop.
- **A sky brighter than the fitting nebula is dimmed to it, for the mirror and the fill light alike.** On the Amarr and
  Gallente skies the Stratios ring turned flat cream or green. Switching each part off alone showed the mirror to be
  the cause; without the fill light, without the dust, or with the ambient gain at 1 it stayed. The factor is
  `min(1, 0.131 / brightest)`, `brightest` being the highest luminance in level 5 of the filtered sky (a roughness of
  about 0.55), and 0.131 that of the fitting nebula (0.1304). Amarr has 0.496, Gallente 0.278 and Caldari 0.193; the
  neutral studio, Minmatar and Jove lie below and stay as they are. The client has no such limit; its Show Info also
  mirrors the sky turned through the ship's centre (`wormholefx` samples along the reflected eye ray), so the gold lies
  underneath there. Matching the mean light instead left Amarr's upper sky at twice the nebula's and turned hulls on
  the dark Minmatar sky bright red. Where the brightest part of a sky is mirrored a SKIN's pattern stays faint, as it
  does on the gold underside in the game.
- **A transparent background mirrors `fitting/previewturrets_cube`,** the grey light band the fitting window's turret
  preview uses: the client's neutral studio. Show Info itself mirrors the universe sky of the hull's faction, which is
  gold for the Sisters of EVE (`a03`, this viewer's Amarr sky). It is `studio-0..5.webp`, 86 KB in all, fetched
  when transparent is chosen. A backdrop folder without it keeps mirroring the nebula.
- **No softening beyond the client.** Holding the mirror's roughness at 0.4 or more was compared; the streaks were
  already gone and it washed out the SKIN's pattern.
- **Left out:** the client's back light, which brightens the sky straight behind the ship up to 4.2 times, as it would
  make the rims brighter. The ambient gain of 5 and its floor stay.
- **Cost:** 16 ms once for each new sky and nothing a frame after it (RTX 3060), 2.1 MB of video memory (twice that while two skies fade).
