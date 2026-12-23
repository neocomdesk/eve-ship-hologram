# Scope decisions — A mesh pulses on its looped curve

_Recorded 2026-12-23. Part of neocom-desk #7785. Replaces the Outrider flare line under "Left out" in
`20261223-070000-effects-follow-the-engines-own-rules.md`._

- **The Outrider's arm-tip jets flare for about three seconds every 15,** as in the game: up from 1.3 s, full from
  2 to 3.5 s, down by 5.25 s. The size and the brightness come from CCP's curves, not from a tuned value.
- **Only a mesh whose size a looped range drives pulses,** with its brightness (`FresnelFactors`) alongside.
  A range that plays once has ended by the time the ship is seen, so it stays settled as before.
- **The build plays the loop, eight moments a second,** settles every binding at each, and keeps the moments a straight
  line between their neighbours would miss. So a curve that drives another curve is followed too.
- **A mesh sized by more than its own scaling, or of no size at rest, does not pulse,** and the build names it.
- **A pulse is a list of moments in the effect layer** (`pulse`, see `docs/building.md`), read in a straight line
  between them. A client from before the key draws the layer at rest.

## Left out

- The lamps that light the plating during the flare, the fire particles and the engine glow at the centre stay at
  their resting level. The particle budget does not rise.
