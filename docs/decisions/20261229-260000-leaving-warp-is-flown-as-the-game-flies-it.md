# Scope decisions — Leaving warp is flown as the game flies it

_Recorded 2026-12-29. Amends "Effects follow the ship's speed and warp" and "Warp moves the engines first", on the way
out of warp only._

- **Asking to leave warp is the end of the warp tunnel.** The client's `Warping.WarpLoop` sets the tunnel's progress to
  its end below `0.00001 × 3 AU × warpSpeedMultiplier` a second.
- **It drops out 2 s after being asked, where the game takes 8 to 24 s** (the owner's departure from the game,
  2026-12-29). The game (`Ballpark::WarpDistance` in `carbonengine/destiny`) decelerates at
  `min(warpSpeedMultiplier / 3, 2)` a second until the ship is below `min(maxVelocity / 2, 100)` m/s, 8.1 s for a
  Cormorant. The viewer brakes between the same two speeds in 2 s. The hull stays in warp all that time, and
  entering siege from warp waits no longer.
- **It drops out** when the client sets `IsWarping` to 0 (`Ship.ExitWarp`, from
  `OnDeactivatingWarp`). The hull unfolds, the warp colour mixes out and the events of leaving warp fire.
- **From there it coasts to a stop** over `mass × agility / 1000000` seconds per factor of e. The lamps follow the
  speed through the file's own curve (`rise` in the `speed-` file) and the flames take `0.8 × speed / maxVelocity`,
  the booster set's own gain (`EveBoosterSet2`) without its acceleration part.
- **The numbers are the hull's base ones** (`flight` in `skins.json`), with no pilot's skills.
- **Leaving before warp was reached keeps the 1.5 s engine ramp,** as does data built without `flight`.
- **A rate curve a state plays once fires its GPU emitter** (`emittersOnWarpExit`): the Cormorant's `Warp_Cooling_Jet`,
  4 to 6.4 s after dropping out. A looped range and an emitter that is on at either end of the range are left to the
  held looks. A CPU particle system driven this way is not fired.
