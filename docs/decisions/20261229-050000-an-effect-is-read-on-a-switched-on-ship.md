# Scope decisions — An effect is read on a switched-on ship

_Recorded 2026-12-29._

- **`ActivationStrength` is 1 at rest,** whatever a child file's controller declares. The game sets it on the
  whole ship, and a child file that declares no default would otherwise read it as 0 and stay dark (the heart
  above the Odysseus's Friendship League hull).
- **A binding whose source is `EveCameraFxAttributes` is not applied.** The value keeps what the file holds. The
  ring has no fixed camera distance, and the bindings seen switch distortion areas, which are not drawn.
