# Scope decisions — Effects follow the engine's own rules

_Recorded 2026-12-23. Part of neocom-desk #7786 and #7785._

Each rule below replaces a guess, and was read from CCP's published engine source or the shipped shader files.

- **A condition on a variable nobody declares never fires.** It is not read as 0. At rest, time in a state is
  long past, so a transition that waits for time has happened.
- **Noise in an expression reads as its mean, 0.5.**
- **A colour curve marked `srgbOutput` gives its value to the power 1/2.2,** as the engine does.
- **A shader setting may be a lone number** (`Tr2FloatParameter`, 1 when the file gives none). It was stepped over
  before, so the disc in a Triglavian core drew at 5 times its brightness. A setting that cannot be read now skips
  its layer and names it, instead of drawing it at a default.
- **A Triglavian core is drawn from `additiveAreas` and black `opaqueAreas`.** The black ball hides what is behind
  it, which is what makes the ring a ring.
- **A child file's `Tr2ControllerReference` is followed,** for its lights as well as its layers.
- **Whatever hangs below a `Billboard3D` node turns to the eye with it.** Its layers carry their
  own turn below that node, and the shader applies the node's turn to the eye.
- **`SPACE_OBJECT_CLIPPING` is accepted and not drawn.** The sphere it clips by has a factor of 0 at rest.
- **An area drawn inside out is accepted when its frame is mirrored,** since the two cancel.
- **Plane lights are sampled one mip level sharper.** The game does this whenever its temporal antialiasing is on.
- **The ring's colour stays as it is.** It matches CCP's colour through the film curve.

## Left out

- The core's transparent shell and its sparks.
- The Outrider's arm lamps flare for about 3 seconds every 15. The ring shows the steady part of that loop.
- The warm ray at the Outrider's arm tips is stronger than in the game's preview. Its colour, mask, size and shader
  maths equal CCP's, so no factor was added to dim it.
- The Stormbringer's wing strips stay faint at the ring's size. Making them glow needs bloom, which
  `20261214-210000` rules out.
