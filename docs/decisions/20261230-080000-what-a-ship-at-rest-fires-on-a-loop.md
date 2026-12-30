# Scope decisions — What a ship at rest fires on a loop is not worth drawing

_Recorded 2026-12-30._

- **One hull fires at rest that is not drawn:** the Tornado Fleet Issue (`mbc3_fn`), whose steam trigger is a curve
  that starts over every 16.05 s. Drawn, it changed 0 to 78 pixels of 2.3 million over seven views, by 17 of 255 at
  most, so it was taken out again.
- **Three hulls fire every locator at once on leaving warp** (`triggerMethood` 2, the engine's spelling): the Oracle
  Navy, Tornado Fleet and Talos Navy Issues. Drawn, the Oracle's changed no pixel and the Tornado's 64 at most. The
  Talos was not measured. They are left out too.
- **The Revelation's siege engine has a trigger that starts over as well,** and is hidden at rest. In siege
  `emittersShownInSiege` already carries it.
- **Left out, as they need what the viewer does not have:** undocking (45 hulls), the kills or rewards of a fight
  (the empire skins' fireworks on 31 looks, the winter 2026 veins on 8), the camera turns and warps the lunar new year
  2026 fireworks count (10 looks), and the Babaroga's beams in siege, which are its attack.
- **Left out, as nothing would be seen:** the lattices of `uw_mm01`, whose light is about 0.01 to 0.025.
