# Scope decisions — Weapon effects are the game's stretch shaders

_Recorded 2026-12-29._

- **Ported from the client's shaders** (`laser`, `projectile`, `artillery`, `blast`, `atomic`, the `sm_depth` versions,
  from their dx11 disassembly): the beam or tracer, the glow at the muzzle, the muzzle flash and the flying shell,
  added to the stored picture like the other lights. Constants and the curves that drive them are read from each
  gun's firing effect and played on the shot's own clock.
- **Falloff maps are numbers, not images.** The game's `laser.dds` and `blast.dds` are rows of floats up to 100 and
  4000 times white, which is what makes the thin white core. The weapon file carries them.
- **The light at the muzzle** goes into 64 places kept free after all the hull's lights (`SPARE_LIGHTS`), with noise at
  its mean, as the other lights are read.
- **The colour is the gun file's own.** In the game the loaded charge recolours the shot; the viewer is not told the
  charge.
- **Left out:** what is drawn at the target (there is none), and the smoke and sparks at the muzzle, which are GPU
  particle emitters.
- **Kept against the letter of the game:** the precursor's glow at the muzzle is hidden with the target in the game's
  shader. Our target is hidden, yet the glow is what the beam looks like with one, so it is drawn.
- **A shot stays on a line to the moving target** while it lasts, as in the game.
- **A shot covers the page behind a clear background** where it is at least 1/32 of white, like the light planes. The
  figure is ours: at 1/8 the wide glow around a muzzle ended in a visible edge.
