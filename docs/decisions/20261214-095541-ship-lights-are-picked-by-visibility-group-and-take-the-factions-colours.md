# Scope decisions — Ship lights are picked by visibility group and take the faction's colours

_Recorded 2026-12-14._

- **A sprite or spotlight set is drawn when it is in the `primary` visibility group, whatever it is named.**
  The build matched the name against `/^primary/` (case-sensitive), so sets named `Primary`, `Sprites` or
  `Spotlights` were dropped. CCP picks sets by visibility group: `EveSOF.SetupSpriteSets` and
  `SetupSpotlightSets` (CarbonEngineJS `sof/EveSOF.js`) skip a set only when the faction's visibility groups
  lack its `visibilityGroup`, which defaults to `primary` (`EveSOFDataMgr.js`). Every one of the 87 factions a
  ship flies carries `primary`, and no faction a ship flies carries the group of any other sprite set, so on
  today's data "in the primary group" is the faction rule, checked per hull. On a full survey this lights 51
  more hulls (the Megathron, Hyperion, Kronos, Golem and others) and gives 27 more hulls their spotlight cones
  (the Abaddon, Rorqual and others). `pickDecals` and the glow decals keep their name match; they are not lights.
- **A light takes its faction's colour for its colour type** (`EveSOF.SetupSpriteSets`: `GetColorSet()[colorType]`
  × the item's `intensity`, then `saturation` on a SOF6 hull, packed as bytes, so clamped to 0–1). The build
  writes the whole colour table, one RGB per colour type in `COLOR_TYPE_NAMES` order, black where the faction
  has none, as `factions.<faction>.lightColors`; and, for a hull where any light differs from 1, each light's
  intensity and saturation as `lightTones.<hull>`, aligned by index with `lights.<hull>`. A light the faction
  colours black is collapsed to nothing, never removed, so its index still matches its bone in `moves`. This
  replaces the guess of decision 20261207-115454 (type 1 red, 7 orange, the rest warm white), which stays as the
  viewer's colour when the faction has no `lightColors` (data from before).
- **Brightness and blink follow CCP's sprite shader** (`blinkinglightspool.fx`, read in its WebGL translation):
  the colour is multiplied by 4.5 at the core and by `1 + blink`, where the blink rises over the first
  `0.05 × rate` of each cycle and falls until `0.2 × rate`, then rests at 0. A light therefore never goes dark;
  the old sine took a blinking light to zero for half its cycle and held a steady one at 0.55. The faction's
  colours are darker than the guess (Gallente primary is about 0.26, 0.49, 0.48), so the gain keeps the lights
  about as visible as before.
- **The sprite's size and fall-off profile are unchanged** (`min(maxScale, 0.08) × 0.14` of the hull, falling off
  as `(1 − r)^2.6`). CCP's quad is the full `minScale`–`maxScale`, grows with distance (`falloff`) and has a sharp
  `(1.1 / (10r + 1) − 0.1)^1.5` core; with our smaller quad that core shrank lights to single pixels. Matching it
  needs `minScale` and `falloff` per light, a further key.
- **The data is additive.** `lights` keeps seven numbers a light (a client from before packs each into eight
  floats, so a longer row would overrun its buffer); it only gains lights on the hulls above, which a client from
  before draws in its guessed colours. `lightTones` and `lightColors` are new keys.
- **Not done.** A faction that adds a visibility group of its own (none today) does not show that group's lights,
  since lights are per hull. Lights of a set other than `primary` on a hull flown in a skin's faction are not read.
