# Scope decisions — A vertex's part is sent as a float, and one paint is set once

_Recorded 2026-12-30._

- **The part index of a posed hull or turret is a 4-byte float per vertex,** not an unsigned byte read as a float.
  Under WSL (Mesa's D3D12 driver) the byte form cost about 1 ms a draw at any canvas size, most likely because the
  driver converts the whole hull's buffer for each draw. The Nidhoggur, with 320 hull draws, took 300 to 430 ms a frame, and the Angel
  dreadnought (`angdn1_t1`, 920 draws) 3.7 s. Windows Chrome (D3D11) was not hit: 12 ms.
  The float is 3 bytes a vertex more.
- **A part's triangle runs are drawn paint by paint.** A hull's triangles are stored in mesh order, so a paint came
  back up to 920 times a frame and its uniforms were sent each time; there are 2 to 8 paints. Runs of one paint
  keep their order. The index buffer is unchanged.
- **Uniform locations are looked up once.** The lookups were about half of the script time of a frame.
