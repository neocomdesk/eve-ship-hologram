# Scope decisions — Ship lights rest small and flash large

_Recorded 2026-12-30. Replaces the size, fall-off and "never goes dark" bullets of `20261214-095541`, and the fixed
falloff distance, the unused `minScale` and the size threshold of `20261214-101641`._

- **The complaint.** The Archon's runway showed every light lit all the time. In the footage the rows are faint dots
  and a single flash runs along each of them.
- **What the game does** (`blinkinglightspool`, dx11 `sm_depth`, build 3857798, disassembled). A sprite is
  `minScale` wide at rest and grows to `maxScale` only in the flash; the flash lasts `0.2 × rate` of the cycle. The
  width is multiplied by the distance to the view plane to the power of `falloff`. It falls off as
  `4.5 × (1.1 / (1 + 10 r) − 0.1)^1.5`, `r` joining the distance from the middle and how deep the sprite is sunk
  behind the surface in half widths, and is multiplied by `1 − fwidth(r)`, so one a few pixels wide thins out to
  nothing. There is no depth test. The viewer drew every light at `maxScale`, with a guessed profile.
- **Nothing else holds the lights back.** The activation strength is 1 on a ship that is online, and the engines do
  not drive sprite sets. Each runway light lags the one before by `0.02 / 0.2` = 0.1 s.
- **CCP's defaults** (`EveSOFDataHullSpriteSetItem`): blink rate 0.1, sizes 1 and 10. An item without a rate was
  drawn steady, and one without a `maxScale` was dropped. Over all 2,566 hull files that is 24,980 and 2,585 of
  152,627 items. Two sprites in one place are now both drawn, as the engine draws them (1,782 items).
- **Data.** New key `lightSizes`, per hull, and `sizes` in a look's `lamps`: runs of `[least, most, falloff, count]`
  in hull units, in the order of `lights`. Without it, or when the runs do not add up to the lights, the lights keep
  one size, as wide as before. `lights` gains rows and blink rates; its columns are as they were.
- **Measured on the Archon**, red above the other channels, of 255: at rest 58 in the footage and 60 here; in the
  flash 95 and 115 (the video is compressed). In the footage the flash moves one light per 3 frames of 30 a second.
  Thanatos, Chimera, Nidhoggur, Aeon and Nyx have no sprite lines; their pictures barely change.
- **Cost.** One more read of the depth buffer a frame; since then all layers share one copy of it. No change in frame
  time was measured (Archon 36 ms before, 34 after; Chimera 54 and 55).
