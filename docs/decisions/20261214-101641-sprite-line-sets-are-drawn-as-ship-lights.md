# Scope decisions — Sprite line sets are drawn as ship lights

_Recorded 2026-12-14._

- **A hull's sprite line sets become rows of `lights`**, the same lights its sprite sets give, because CCP draws them
  with the same `blinkinglightspool.fx` (CarbonEngineJS `EveSOF.SetupSpriteLineSets`,
  `EveSpriteLineSet.ReallocateResources`). 16 hulls have them (391 read): the Celestis, the Deathless, the Upwell
  hulls, the plinths and hangar entries among them, from 30 to 1,333 lights a hull.
- **Each line item is expanded as CCP does** (`EveSOFDataHullSpriteLineSetItem.GetPositions`): a line is
  `trunc(scaling.x)` lights, `spacing` apart along the item's turned x axis from its position; a circle
  (`isCircle`) is `trunc(spacing)` lights at `(scaling.x sin a, 0, scaling.y cos a)`, `a = 2π i / spacing`, turned and
  moved to its position. Light `i` blinks at `blinkPhase + blinkPhaseShift × i`.
- **CCP's defaults fill what a line item leaves out**: blink rate 0.1, scales 1 to 10, colour type 0, intensity and
  saturation 1, falloff 0, bone 0. A line set is picked by visibility group like a sprite set (`primary`; so the
  Upwell `crisis` and the `cny_2026` hangar lines are left out), comes after the sprite sets, and is held to the same
  1,024 lights a hull.
- **A light's size now takes CCP's `falloff`**, as seen from where the camera rests: `maxScale × d^falloff`, with
  `d` the camera's rest distance (`DISTANCE` in `src/camera.ts`) times the hull's bounding radius, in metres. CCP
  grows a sprite by `viewZ^falloff` every frame; without it the line lights of a 4 km hull (2 m, falloff 0.45) were
  under a pixel. It applies to sprite set items with a `falloff` too. The size is fixed at that distance: zooming
  does not grow them.
- **The data is the `lights` key it was**: more rows, each the same 7 numbers, and `lightTones` and the light
  riders in `moves` stay row for row. A client from before draws them as they are.
- **Not done.** The light a line item casts on the hull (sof6 `item.light`, `EveSpriteLight`) is not cast. `minScale`
  is not used (as for sprite sets, the size is `maxScale`). A line item that names no colour type takes colour
  type 0, the faction's primary colour, as the class default says; not checked pixel for pixel against
  CarbonEngineJS.
