# Scope decisions — What a ship at rest fires on a loop

_Recorded 2026-12-30._

- **A trigger curve that cycles fires for as long as the ship is shown.** When a playing curve set drives a
  propagator's `trigger` with a curve that starts over (`extrapolationAfter` 1), each pulse fires as it ends, and the
  next pulse clears it. Today that is the steam of the Tornado Fleet Issue (`mbc3_fn`): six bursts in 16.05 s. It is
  written to `emittersFired`, as the idle cycles are.
- **A propagator that is hidden at rest does not fire.** The Revelation's siege engine has such a trigger too, and is
  drawn only in siege, where `emittersShownInSiege` already carries it.
- **`triggerMethood` 2 (the engine's spelling) fires every locator at once,** with no sphere to wait for and nothing
  cleared by its curve. That gives the Oracle Navy, Tornado Fleet and Talos Navy Issues their full burst on leaving
  warp.
- **Left out, as they need what the viewer does not have:** undocking (45 hulls), the kills or rewards of a fight
  (the empire skins' fireworks on 31 looks, the winter 2026 veins on 8), the camera turns and warps the lunar new year
  2026 fireworks count (10 looks), and the Babaroga's beams in siege, which are its attack.
- **Left out, as nothing would be seen:** the lattices of `uw_mm01`, whose light is about 0.01 to 0.025.
