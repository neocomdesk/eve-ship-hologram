# Scope decisions — The 64 light cap stays for now

_Recorded 2026-12-30. Measured, not built._

- **What is dropped.** With the caps raised to 512 a list: Nidhoggur 572 of 636 lights, Archon 672 of 736, Thanatos 123
  of 187, Chimera 91 of 155 (the first two hold more than 512 points, so more still). They are the small ones: strip,
  bay and sprite lights with a median reach of 0.03 to 0.07 of the hull. None is a deck pool.
- **More hulls reach it since.** With the spotlights of effect files 108 hulls want more than 64; see
  `20261230-070000-spotlights-in-effect-files-light-the-hull.md`.
- **What it costs the picture.** From above 0.6% to 2% of the hull's pixels differ by more than 8 of 255. From below,
  where the bays are, 6% to 11%.
- **Another choice of 64 does not help.** Ranking by brightness (today), by brightness times reach, or by brightness
  times reach squared was scored against all lights in 12 views. Each wins some views and loses others.
- **The engine has no cap.** It makes a light list per 16 pixel tile and drops lights under 7 pixels across.
- **What would fix it:** a light list per cell of a 16³ grid around the ship, made once at load. A cell would hold at
  most 42 lights (median 7 to 23), fewer than the 64 every pixel walks through now, so phones should gain. Looping over
  all lights instead took the Archon from 36 to 50 ms a frame. It needs longer lists in the data, and a way to
  handle lights on moving parts and in siege, so it is a piece of work of its own.
