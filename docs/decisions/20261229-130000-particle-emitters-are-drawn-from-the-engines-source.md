# Scope decisions — Particle emitters are drawn from the engine's source

_Recorded 2026-12-29._

- **GPU emitters follow carbonengine/trinity's `Emit.fx`, `Update.fx` and `GpuParticles.fxh`; the sprite shaders (`1layerdynv2`, `2layerdynmaskv2`) follow their disassembly.** The viewer integrates each particle from its birth in the vertex shader, in at most 32 steps (8 in a compact view, which also draws half the particles), so a long lived turbulent particle drifts less exactly than the game's frame by frame one.
- **Quadratic drag (a negative `drag`) is stepped implicitly.** The engine steps it explicitly at the frame time (`Update.fx`); the viewer's steps are longer for a long lived particle, where the explicit step turns the velocity round and diverges.
- **Slow frames drop the emitters before the fog and flames.**
- **Not reproduced on GPU particles:** soft depth, fog volume lighting, sorting and the fade under two pixels.
- **Left undrawn, and named by the build:** a system an effect propagator fires on an event (`20261229-140000-propagators-an-idle-ship-fires-are-drawn.md`), a CPU system drawn with another shader than the two above, a force other than drag, attraction and a push, a system its containers scale to nothing at rest (the Triglavian side ports), a GPU emitter that only emits when told to, a splash whose rate curve does not loop and is shorter than its particles live, and a hull's emitters past 4096 particles.
- **`EveChildLineSet` stays undrawn.** Its brightness is a distance curve on `lines3d.fx` ribbons over `EveCurveLineSet` geometry, neither of which is read; five hulls carry one.
