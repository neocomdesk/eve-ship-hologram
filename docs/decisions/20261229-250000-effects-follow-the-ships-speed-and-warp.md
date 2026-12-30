# Scope decisions — Effects follow the ship's speed and warp

_Recorded 2026-12-29. Amends "Effect drivers are read as the engine reads them": the ship at rest is still read with
speed 0._

- **The hull lamps' brightness is the ship's speed.** A hull's `AnimValue_ShipSpeed` controller animates its curve
  set to `ShipSpeed()/ShipMaxSpeed()`. On the Cormorant the light mixer's brightness is 0.5 stopped, 0.85 at full
  speed and 2.0 from twice that, which warp passes.
- **The warp colour is the faction's `SecondaryLight`,** mixed in by the effect file's own curve (`Colour_LerpSiege`
  on the Cormorant) over the `Normal2Warp` range of its `ShipStandard` set, and out over `Warp2Normal`.
- **Three looks are built:** stopped (the usual files), at speed, and in warp (the ship controller walked to its
  `warp` state). Where they differ, `effectsInWarp` names a `speed-` file with the last two, and `into` and `outOf`:
  how far the colour has changed every 0.25 s, sampled from the file's own curves.
- **The viewer blends them.** Its engine ramp stands for the speed. The curve's clock starts when warp is asked for.
  A hull without those ranges changes colour with the engines.
- **Not drawn:** the point and spot lights these lamps cast on the hull at speed or in warp, the `Warp_Cooling_Jet`
  particle system, and the in-between brightness of a ship at part speed. Leaving warp, the orange fades with the
  engines' 1.5 s more quickly than the game's ship slows.
